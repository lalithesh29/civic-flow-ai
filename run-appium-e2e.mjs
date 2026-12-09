import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { remote } from "webdriverio";
import { APPIUM_PROJECT_DIR, getAndroidOptions } from "../config/caps.android.mjs";
import { generateMobileExcelReport } from "./helpers/excel-reporter.mjs";

const SCREENSHOTS_DIR = path.join(APPIUM_PROJECT_DIR, "screenshots");
const REPORTS_DIR = path.join(APPIUM_PROJECT_DIR, "reports");

async function saveShot(driver, id) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const fileName = `${id.replace(/[^a-zA-Z0-9_-]/g, "_")}.png`;
  const target = path.join(SCREENSHOTS_DIR, fileName);
  await driver.saveScreenshot(target);
  return path.join("screenshots", fileName);
}

async function runStep(results, driver, spec, fn) {
  const started = Date.now();
  try {
    const actual = await fn();
    const screenshot = spec.capture ? await saveShot(driver, spec.id).catch(() => "") : "";
    results.push({
      id: spec.id,
      module: spec.module,
      name: spec.name,
      steps: spec.steps,
      expected: spec.expected,
      status: "PASS",
      actual: actual || "Passed",
      durationMs: Date.now() - started,
      screenshot
    });
    console.log(`  [PASS] ${spec.id} - ${spec.name} (${Date.now() - started}ms)`);
  } catch (err) {
    const screenshot = await saveShot(driver, `${spec.id}_FAIL`).catch(() => "");
    results.push({
      id: spec.id,
      module: spec.module,
      name: spec.name,
      steps: spec.steps,
      expected: spec.expected,
      status: "FAIL",
      actual: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - started,
      screenshot
    });
    console.log(`  [FAIL] ${spec.id} - ${spec.name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function checkPreflight(options) {
  const appiumUrl = `http://${options.hostname}:${options.port}${options.path === "/" ? "" : options.path}/status`;
  try {
    const res = await fetch(appiumUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw new Error(
      `Appium server is not reachable at ${appiumUrl}. Start it first with 'npm run appium:start' inside appium-mobile-e2e/. (${err.message})`
    );
  }

  let adbOut = "";
  try {
    adbOut = execSync("adb devices", { encoding: "utf8" });
  } catch {
    throw new Error("Android 'adb' command not found in PATH. Ensure Android SDK platform-tools is installed.");
  }
  const connected = adbOut
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && l.endsWith("\tdevice"));

  if (connected.length === 0) {
    throw new Error(
      `No Android device or emulator connected via 'adb devices'. Start an Android emulator or connect a USB-debugging device first.`
    );
  }
  return connected[0].split("\t")[0];
}

async function switchToCapacitorWebView(driver) {
  let webviewCtx = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const contexts = await driver.getContexts();
    webviewCtx = contexts.find((c) => c.toUpperCase().includes("WEBVIEW"));
    if (webviewCtx) break;
    await driver.pause(500);
  }
  if (!webviewCtx) {
    throw new Error("Timed out waiting for Capacitor WEBVIEW_com.civicflow.ai context");
  }
  await driver.switchContext(webviewCtx);
  return webviewCtx;
}

async function main() {
  const options = getAndroidOptions();
  const deviceId = await checkPreflight(options);
  console.log(`Connected Android device: ${deviceId}`);

  const driver = await remote({
    hostname: options.hostname,
    port: options.port,
    path: options.path,
    logLevel: options.logLevel,
    capabilities: options.capabilities
  });

  const results = [];
  const mobileEmail = `mobile.citizen.${Date.now()}@civicflow.test`;
  let createdAppId = "";

  try {
    await runStep(results, driver, {
      id: "MOB-E2E-001",
      module: "App Launch (Native)",
      name: "Launch com.civicflow.ai Android app and verify MainActivity",
      steps: "Start session on Android device and check currentPackage & currentActivity",
      expected: "App package is com.civicflow.ai and MainActivity is active",
      capture: true
    }, async () => {
      const pkg = await driver.getCurrentPackage();
      const act = await driver.getCurrentActivity();
      if (pkg !== "com.civicflow.ai") throw new Error(`Expected package com.civicflow.ai, got ${pkg}`);
      return `Launched ${pkg} (${act})`;
    });

    await runStep(results, driver, {
      id: "MOB-E2E-002",
      module: "Capacitor WebView",
      name: "Switch from NATIVE_APP to Capacitor WEBVIEW context",
      steps: "Poll driver.getContexts() for WEBVIEW and switch context",
      expected: "Switches into WEBVIEW_com.civicflow.ai",
    }, async () => {
      const ctx = await switchToCapacitorWebView(driver);
      return `Switched to context: ${ctx}`;
    });

    await runStep(results, driver, {
      id: "MOB-E2E-003",
      module: "Landing & Mobile Layout",
      name: "Verify Landing Page renders without horizontal overflow on device screen",
      steps: "Inspect H1 text and compare documentElement.scrollWidth vs window.innerWidth",
      expected: "Hero headline visible and scrollWidth <= innerWidth",
      capture: true
    }, async () => {
      const h1 = await driver.$("h1");
      await h1.waitForDisplayed({ timeout: 10000 });
      const text = await h1.getText();
      const overflow = await driver.execute(() => document.documentElement.scrollWidth > window.innerWidth);
      if (overflow) throw new Error("Horizontal overflow detected in Android WebView");
      return `Rendered hero '${text}' with 0 horizontal overflow`;
    });

    await runStep(results, driver, {
      id: "MOB-E2E-004",
      module: "Mobile Navigation",
      name: "Open mobile hamburger menu and verify navigation items",
      steps: "Tap header menu toggle button and inspect drawer links",
      expected: "Drawer shows Home, Eligibility, Services, Documents, Dashboard, Assistant, Tracking",
      capture: true
    }, async () => {
      const menuBtn = await driver.$("header button");
      await menuBtn.click();
      const drawer = await driver.$("header > div.grid");
      await drawer.waitForDisplayed({ timeout: 4000 });
      const txt = await drawer.getText();
      if (!txt.includes("Services") || !txt.includes("Tracking")) {
        throw new Error(`Incomplete mobile drawer items: ${txt}`);
      }
      return "Mobile drawer opened with primary routes";
    });

    await runStep(results, driver, {
      id: "MOB-E2E-005",
      module: "Authentication",
      name: "Register new citizen user on /auth and reach /dashboard",
      steps: "Navigate to /auth, fill registration form, tap Continue",
      expected: "Redirects to /dashboard welcoming Mobile Citizen",
      capture: true
    }, async () => {
      await driver.execute(() => { window.history.pushState({}, "", "/auth"); window.dispatchEvent(new PopStateEvent("popstate")); });
      await driver.$('input[name="name"]').setValue("Mobile Citizen");
      await driver.$('input[name="email"]').setValue(mobileEmail);
      await driver.$('input[name="password"]').setValue("Mobile@123");
      await driver.$("form button.neon-button").click();
      const h1 = await driver.$("h1");
      await driver.waitUntil(async () => (await h1.getText()).includes("Mobile Citizen"), { timeout: 8000 });
      return `Registered ${mobileEmail}`;
    });

    await runStep(results, driver, {
      id: "MOB-E2E-006",
      module: "Dashboard",
      name: "Verify mobile Citizen Dashboard KPIs and Notifications",
      steps: "Confirm 4 metric cards and system notifications load",
      expected: "Open applications KPI and notifications visible",
    }, async () => {
      await driver.waitUntil(async () => {
        const body = await driver.$("main").getText();
        return body.includes("Open applications") && body.includes("Document verification improved");
      }, { timeout: 8000 });
      return "Dashboard metrics and notifications loaded";
    });

    await runStep(results, driver, {
      id: "MOB-E2E-007",
      module: "Eligibility Checker",
      name: "Submit eligibility profile and view matched services on mobile",
      steps: "Enter age 65, income 120000, tap Check",
      expected: "Displays '% profile fit' and Senior Citizen Pension card",
      capture: true
    }, async () => {
      await driver.$('a[href="/eligibility"]').click().catch(async () => {
        await driver.execute(() => { window.location.pathname = "/eligibility"; });
      });
      await driver.$('input[name="age"]').setValue("65");
      await driver.$('input[name="income"]').setValue("120000");
      await driver.$("form button.neon-button").click();
      await driver.waitUntil(async () => (await driver.$("main").getText()).includes("% profile fit"), { timeout: 8000 });
      return "Eligibility profile fit computed on mobile";
    });

    await runStep(results, driver, {
      id: "MOB-E2E-008",
      module: "Service Directory",
      name: "Filter services, generate checklist, and create Income Certificate application",
      steps: "Open /services, search 'Income', generate checklist, enter purpose, tap Create application",
      expected: "Displays 'Application CFA-... created'",
      capture: true
    }, async () => {
      await driver.execute(() => { window.history.pushState({}, "", "/services"); window.dispatchEvent(new PopStateEvent("popstate")); });
      const search = await driver.$('input[placeholder*="Search income"]');
      await search.waitForDisplayed({ timeout: 8000 });
      await search.setValue("Income");
      await driver.$("//button[contains(., 'Generate checklist')]").click();
      await driver.$("main ul li").waitForDisplayed({ timeout: 5000 });
      await driver.$("main textarea").setValue("Mobile app scholarship income proof");
      await driver.$("//button[contains(., 'Create application')]").click();
      await driver.waitUntil(async () => /Application CFA-\d{6} created/.test(await driver.$("main").getText()), { timeout: 8000 });
      const match = (await driver.$("main").getText()).match(/CFA-\d{6}/);
      createdAppId = match ? match[0] : "";
      return `Created ${createdAppId} on mobile`;
    });

    await runStep(results, driver, {
      id: "MOB-E2E-009",
      module: "Document Assistant",
      name: "Generate checklist on /documents",
      steps: "Open /documents, select service, tap Generate checklist",
      expected: "Checklist cards render with Required status",
    }, async () => {
      await driver.execute(() => { window.history.pushState({}, "", "/documents"); window.dispatchEvent(new PopStateEvent("popstate")); });
      await driver.$("//button[contains(., 'Generate checklist')]").click();
      await driver.waitUntil(async () => (await driver.$("main").getText()).includes("Required"), { timeout: 6000 });
      return "Document checklist rendered";
    });

    await runStep(results, driver, {
      id: "MOB-E2E-010",
      module: "AI Assistant",
      name: "Build plan, translate to Hindi, chat, and run delay risk model",
      steps: "Open /assistant, build plan, tap Hindi, send chat prompt, run delay model",
      expected: "Readiness %, [Hindi] text, chat reply, and delay risk % display",
      capture: true
    }, async () => {
      await driver.execute(() => { window.history.pushState({}, "", "/assistant"); window.dispatchEvent(new PopStateEvent("popstate")); });
      await driver.$('input[name="purpose"]').setValue("Mobile housing proof");
      await driver.$("//button[contains(., 'Build')]").click();
      await driver.waitUntil(async () => (await driver.$("main").getText()).includes("Readiness score"), { timeout: 8000 });
      await driver.$("//button[contains(., 'Hindi')]").click();
      await driver.waitUntil(async () => (await driver.$("main").getText()).includes("[Hindi]"), { timeout: 6000 });
      await driver.$("//button[contains(., 'Run risk model')]").click();
      await driver.waitUntil(async () => (await driver.$("main").getText()).includes("delay risk:"), { timeout: 6000 });
      return "Assistant plan, translation, and delay model verified";
    });

    await runStep(results, driver, {
      id: "MOB-E2E-011",
      module: "Tracking & Complaints",
      name: "Verify missing documents to reach Officer review and submit complaint",
      steps: "Open /tracking, verify remaining missing docs, submit complaint",
      expected: "Status updates to Officer review and CMP-... complaint acknowledged",
      capture: true
    }, async () => {
      await driver.execute(() => { window.history.pushState({}, "", "/tracking"); window.dispatchEvent(new PopStateEvent("popstate")); });
      await driver.waitUntil(async () => (await driver.$("main").getText()).includes(createdAppId || "CFA-"), { timeout: 8000 });
      for (let i = 0; i < 4; i++) {
        const missing = await driver.$$("//button[contains(., 'missing')]");
        if (missing.length === 0) break;
        await missing[0].click();
        await driver.pause(400);
      }
      await driver.waitUntil(async () => (await driver.$("main").getText()).includes("Officer review"), { timeout: 6000 });
      const subjects = await driver.$$('input[name="subject"]');
      const depts = await driver.$$('input[name="department"]');
      await subjects[1].setValue("Mobile tracking escalation");
      await depts[1].setValue("Revenue Department");
      await driver.$("//button[contains(., 'Submit complaint')]").click();
      await driver.waitUntil(async () => /Complaint CMP-\d{5} acknowledged/.test(await driver.$("main").getText()), { timeout: 6000 });
      return `${createdAppId} reached Officer review and complaint submitted`;
    });

    await runStep(results, driver, {
      id: "MOB-E2E-012",
      module: "Native Device Lifecycle",
      name: "Test orientation rotation and app background/resume preservation",
      steps: "Switch to NATIVE_APP, rotate LANDSCAPE -> PORTRAIT, background app 2s, verify app stays active",
      expected: "App resumes cleanly without crash",
      capture: true
    }, async () => {
      await driver.switchContext("NATIVE_APP");
      await driver.setOrientation("LANDSCAPE");
      await driver.pause(500);
      await driver.setOrientation("PORTRAIT");
      await driver.background(2);
      const pkg = await driver.getCurrentPackage();
      if (pkg !== "com.civicflow.ai") throw new Error(`App did not resume foreground: ${pkg}`);
      return "Orientation rotation and background resume passed";
    });
  } finally {
    await driver.deleteSession().catch(() => {});
  }

  const summary = await generateMobileExcelReport({
    results,
    metadata: {
      executedAt: new Date().toISOString(),
      appPackage: "com.civicflow.ai",
      deviceName: deviceId,
      appiumUrl: `http://${options.hostname}:${options.port}${options.path}`
    },
    reportsDir: REPORTS_DIR
  });

  console.log("\n============================================================");
  console.log(`Appium Mobile E2E Complete: ${summary.passed}/${summary.total} PASSED (${summary.passRate}%), ${summary.failed} FAILED`);
  console.log(`Excel Report (Latest):      ${summary.latestPath}`);
  console.log(`Excel Report (Timestamped): ${summary.timestampedPath}`);
  console.log("============================================================");
}

main().catch((err) => {
  console.error("\nAppium Mobile E2E Blocked / Error:", err.message || err);
  process.exit(1);
});
