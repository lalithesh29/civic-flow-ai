import fs from "node:fs";
import path from "node:path";
import { Builder, By, until } from "selenium-webdriver";
import chrome from "selenium-webdriver/chrome.js";
import edge from "selenium-webdriver/edge.js";
import { SELENIUM_DIR, startAppServers } from "./helpers/app-servers.mjs";
import { generateExcelReport } from "./helpers/excel-reporter.mjs";

const SCREENSHOTS_DIR = path.join(SELENIUM_DIR, "screenshots");
const REPORTS_DIR = path.join(SELENIUM_DIR, "reports");
const FIXTURES_DIR = path.join(SELENIUM_DIR, "fixtures");

function createDriver(browserName) {
  if (browserName === "edge") {
    const options = new edge.Options();
    options.addArguments("--headless=new", "--disable-gpu", "--no-sandbox", "--window-size=1440,900");
    return new Builder().forBrowser("MicrosoftEdge").setEdgeOptions(options).build();
  }
  const options = new chrome.Options();
  options.addArguments("--headless=new", "--disable-gpu", "--no-sandbox", "--window-size=1440,900");
  return new Builder().forBrowser("chrome").setChromeOptions(options).build();
}

async function scrollClick(driver, element) {
  await driver.executeScript("arguments[0].scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' });", element);
  await driver.sleep(100);
  await element.click();
}

async function takeShot(driver, name) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const fileName = `${name.replace(/[^a-zA-Z0-9_-]/g, "_")}.png`;
  const fullPath = path.join(SCREENSHOTS_DIR, fileName);
  const b64 = await driver.takeScreenshot();
  fs.writeFileSync(fullPath, Buffer.from(b64, "base64"));
  return path.join("screenshots", fileName);
}

async function runCase(results, driver, spec, fn) {
  const started = Date.now();
  let url = "";
  try {
    const actual = await fn();
    url = await driver.getCurrentUrl().catch(() => "");
    let screenshot = "";
    if (spec.captureScreenshot) {
      screenshot = await takeShot(driver, spec.id);
    }
    results.push({
      id: spec.id,
      module: spec.module,
      category: spec.category,
      name: spec.name,
      steps: spec.steps,
      expected: spec.expected,
      status: "PASS",
      actual: actual || "Passed as expected",
      durationMs: Date.now() - started,
      url,
      screenshot
    });
    console.log(`  [PASS] ${spec.id} - ${spec.name} (${Date.now() - started}ms)`);
  } catch (err) {
    url = await driver.getCurrentUrl().catch(() => "");
    const screenshot = await takeShot(driver, `${spec.id}_FAIL`).catch(() => "");
    results.push({
      id: spec.id,
      module: spec.module,
      category: spec.category,
      name: spec.name,
      steps: spec.steps,
      expected: spec.expected,
      status: "FAIL",
      actual: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - started,
      url,
      screenshot,
      severity: spec.severity || "P1",
      recommendation: spec.recommendation || ""
    });
    console.log(`  [FAIL] ${spec.id} - ${spec.name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  const useEdge = process.argv.includes("--browser=edge") || process.env.SELENIUM_BROWSER === "edge";
  const browserLabel = useEdge ? "Microsoft Edge (Headless)" : "Google Chrome (Headless)";

  fs.mkdirSync(FIXTURES_DIR, { recursive: true });
  const sampleUploadPath = path.join(FIXTURES_DIR, "sample-aadhaar.png");
  // Minimal valid 1x1 PNG bytes for realistic file upload via <input type="file">
  const pngBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
    "base64"
  );
  fs.writeFileSync(sampleUploadPath, pngBytes);

  console.log("Starting CivicFlow backend & frontend servers for Selenium E2E...");
  const servers = await startAppServers();
  console.log(`Web URL: ${servers.baseUrl} | API URL: ${servers.apiBaseUrl}`);

  let driver;
  const results = [];
  const citizenEmail = `e2e.citizen.${Date.now()}@civicflow.test`;
  let createdAppId = "";

  try {
    driver = await createDriver(useEdge ? "edge" : "chrome");
    await driver.manage().setTimeouts({ implicit: 4000, pageLoad: 15000 });

    // -----------------------------------------------------------------------
    // 1. LANDING PAGE & NAVIGATION
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-001",
      module: "Landing Page",
      category: "Functional / UI",
      name: "Landing page loads hero, workflow steps, and services",
      steps: "Open '/', wait for hero H1, verify CTA links and workflow cards",
      expected: "Hero headline, 'Launch CivicFlow', 'Explore services', and 4 workflow steps render",
      captureScreenshot: true
    }, async () => {
      await driver.get(servers.baseUrl);
      const h1 = await driver.wait(until.elementLocated(By.css("h1")), 8000);
      await driver.wait(async () => (await h1.getText()).trim().length > 0, 5000);
      const h1Text = await h1.getText();
      if (!h1Text.includes("AI-powered public service")) throw new Error(`Unexpected H1: ${h1Text}`);
      const bodyText = await driver.findElement(By.css("body")).getText();
      for (const expected of ["Launch CivicFlow", "Explore services", "Check eligibility", "Income Certificate"]) {
        if (!bodyText.includes(expected)) throw new Error(`Missing landing text: ${expected}`);
      }
      return `Loaded hero: "${h1Text}"`;
    });

    await runCase(results, driver, {
      id: "SEL-E2E-002",
      module: "Landing Page",
      category: "UI/UX Branding",
      name: "Browser tab <title> should be branded CivicFlow AI",
      steps: "Inspect document.title on '/'",
      expected: "document.title contains 'CivicFlow'",
      severity: "P2",
      recommendation: "Update <title> in frontend/index.html from 'frontend' to 'CivicFlow AI'."
    }, async () => {
      const title = await driver.getTitle();
      if (!title.toLowerCase().includes("civicflow")) {
        throw new Error(`Browser tab title is '${title}' instead of branded CivicFlow title`);
      }
      return `Title: ${title}`;
    });

    await runCase(results, driver, {
      id: "SEL-E2E-003",
      module: "Landing Page",
      category: "UI/UX 3D / Media",
      name: "Three.js 3D hero canvas renders cleanly",
      steps: "Check for <canvas> element inside hero section",
      expected: "Canvas element present with non-zero bounding box",
    }, async () => {
      const canvas = await driver.findElement(By.css("canvas"));
      const rect = await canvas.getRect();
      if (rect.width <= 0 || rect.height <= 0) throw new Error(`Canvas collapsed: ${rect.width}x${rect.height}`);
      return `Canvas rendered at ${Math.round(rect.width)}x${Math.round(rect.height)}px`;
    });

    await runCase(results, driver, {
      id: "SEL-E2E-004",
      module: "Navigation & Responsive",
      category: "UI/UX Mobile",
      name: "Mobile viewport (390x844) has no horizontal overflow and opens hamburger menu",
      steps: "Resize to 390x844, verify scrollWidth <= innerWidth, click mobile menu button",
      expected: "No horizontal overflow and mobile drawer displays navigation links",
      captureScreenshot: true
    }, async () => {
      await driver.manage().window().setRect({ width: 390, height: 844 });
      const overflow = await driver.executeScript("return document.documentElement.scrollWidth > window.innerWidth;");
      if (overflow) throw new Error("Horizontal page overflow detected at 390px width");
      const menuBtn = await driver.findElement(By.css("header button.lg\\:hidden"));
      await menuBtn.click();
      const drawer = await driver.findElement(By.css("header > div.grid"));
      const drawerText = await drawer.getText();
      if (!drawerText.includes("Dashboard") || !drawerText.includes("Services")) {
        throw new Error(`Drawer missing nav links: ${drawerText}`);
      }
      return "390x844 layout clean; mobile drawer opened with links";
    });

    await runCase(results, driver, {
      id: "SEL-E2E-005",
      module: "Navigation & Responsive",
      category: "UI/UX Mobile Defect",
      name: "Mobile navigation drawer exposes Sign in / Logout action",
      steps: "Inspect mobile drawer buttons/links at 390x844",
      expected: "Mobile drawer includes 'Sign in' or 'Logout' action",
      severity: "P1",
      recommendation: "Add Sign in / Logout button inside the mobile menu drawer in Shell (App.tsx)."
    }, async () => {
      const drawerText = await driver.findElement(By.css("header > div.grid")).getText();
      await driver.manage().window().setRect({ width: 1440, height: 900 });
      if (!drawerText.includes("Sign in") && !drawerText.includes("Logout")) {
        throw new Error("Mobile drawer omits Sign in / Logout button — mobile users cannot sign in from header");
      }
      return "Mobile drawer includes auth action";
    });

    // -----------------------------------------------------------------------
    // 2. ROUTE GUARDS & 404 HANDLING
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-006",
      module: "Routing & Auth Guard",
      category: "Security / Functional",
      name: "Unauthenticated visit to /dashboard redirects to /auth",
      steps: "Navigate directly to '/dashboard' without session",
      expected: "Redirects to '/auth' displaying 'Secure citizen access'",
    }, async () => {
      await driver.get(`${servers.baseUrl}/dashboard`);
      await driver.wait(until.urlContains("/auth"), 5000);
      const h1 = await driver.findElement(By.css("h1")).getText();
      if (!h1.includes("Secure citizen access")) throw new Error(`Expected Auth page, got ${h1}`);
      return "Redirected unauthenticated user to /auth";
    });

    await runCase(results, driver, {
      id: "SEL-E2E-007",
      module: "Routing & Auth Guard",
      category: "UI/UX Error Handling",
      name: "Unknown route renders a user-friendly 404 page",
      steps: "Navigate to '/nonexistent-route-check'",
      expected: "Displays 404 / 'Not found' message instead of empty main area",
      severity: "P2",
      recommendation: "Add <Route path='*' element={<NotFoundPage />} /> in App.tsx."
    }, async () => {
      await driver.get(`${servers.baseUrl}/nonexistent-route-check`);
      const mainText = await driver.executeScript("return document.querySelector('main')?.innerText || '';");
      if (!mainText.trim()) {
        throw new Error("Blank page rendered for unknown route (no '*' 404 fallback route)");
      }
      return `Rendered fallback: ${mainText.slice(0, 60)}`;
    });

    // -----------------------------------------------------------------------
    // 3. AUTHENTICATION (REGISTER + RELOAD + LOGIN)
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-008",
      module: "Authentication",
      category: "Functional E2E",
      name: "Register new citizen account and land on Citizen Dashboard",
      steps: "Open '/auth', fill name/email/password, submit 'Continue'",
      expected: "Redirects to '/dashboard' and shows 'Welcome, Selenium Citizen'",
      captureScreenshot: true
    }, async () => {
      await driver.get(`${servers.baseUrl}/auth`);
      await driver.findElement(By.css('input[name="name"]')).sendKeys("Selenium Citizen");
      await driver.findElement(By.css('input[name="email"]')).sendKeys(citizenEmail);
      await driver.findElement(By.css('input[name="password"]')).sendKeys("Selenium@123");
      await driver.findElement(By.css("form button.neon-button")).click();
      await driver.wait(until.urlContains("/dashboard"), 7000);
      const h1 = await driver.wait(until.elementLocated(By.css("h1")), 5000);
      await driver.wait(async () => (await h1.getText()).includes("Selenium Citizen"), 5000);
      return `Registered ${citizenEmail} and redirected to /dashboard`;
    });

    await runCase(results, driver, {
      id: "SEL-E2E-009",
      module: "Dashboard",
      category: "Functional E2E",
      name: "Dashboard displays KPI cards, Next actions, and system Notifications",
      steps: "Inspect metric cards and notification list on '/dashboard'",
      expected: "Shows 4 KPI cards and seeded notifications",
      captureScreenshot: true
    }, async () => {
      await driver.wait(async () => {
        const txt = await driver.findElement(By.css("main")).getText();
        return txt.includes("Open applications") && txt.includes("Document verification improved");
      }, 6000);
      return "Dashboard metrics, next actions, and notifications rendered";
    });

    await runCase(results, driver, {
      id: "SEL-E2E-010",
      module: "Dashboard",
      category: "Auth Reload Stability",
      name: "Page refresh on /dashboard preserves authenticated API requests without 401",
      steps: "Call driver.navigate().refresh() on '/dashboard', check console/network and loaded notifications",
      expected: "Notifications and dashboard data reload cleanly after browser refresh",
      severity: "P1",
      recommendation: "Set api.defaults.headers.common.Authorization synchronously when reading localStorage in useAuth()."
    }, async () => {
      await driver.navigate().refresh();
      await driver.sleep(1200);
      const mainText = await driver.findElement(By.css("main")).getText();
      if (!mainText.includes("Document verification improved")) {
        throw new Error("Dashboard failed to reload notifications after page refresh (auth header race on mount)");
      }
      return "Dashboard reloaded notifications cleanly after refresh";
    });

    // -----------------------------------------------------------------------
    // 4. ELIGIBILITY CHECKER
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-011",
      module: "Eligibility Checker",
      category: "Functional E2E",
      name: "Eligibility form computes profile fit score, AI summary, and matched services",
      steps: "Navigate to '/eligibility', enter age 65, income 120000, Senior citizen, Owns property, click Check",
      expected: "Displays '% profile fit', AI summary, and Senior Citizen Pension recommendation",
      captureScreenshot: true
    }, async () => {
      await driver.get(`${servers.baseUrl}/eligibility`);
      await driver.findElement(By.css('input[name="age"]')).sendKeys("65");
      await driver.findElement(By.css('input[name="income"]')).sendKeys("120000");
      await driver.findElement(By.css('select[name="category"]')).sendKeys("Senior citizen");
      await driver.findElement(By.css('input[name="ownsProperty"]')).click();
      await driver.findElement(By.css("form button.neon-button")).click();
      await driver.wait(async () => {
        const txt = await driver.findElement(By.css("main")).getText();
        return txt.includes("% profile fit") && txt.includes("Senior Citizen Pension");
      }, 6000);
      return "Eligibility score and Senior Citizen Pension card rendered";
    });

    // -----------------------------------------------------------------------
    // 5. SERVICE DIRECTORY (SEARCH, FILTER, CHECKLIST, CREATE APPLICATION)
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-012",
      module: "Service Directory",
      category: "Functional E2E",
      name: "Service Directory loads 18 services and filters by category and search query",
      steps: "Navigate to '/services', click 'Certificates', type 'Income' in search",
      expected: "Narrows service cards to 'Income Certificate'",
    }, async () => {
      await driver.get(`${servers.baseUrl}/services`);
      await driver.wait(async () => (await driver.findElements(By.css("main h3"))).length === 18, 6000);
      const buttons = await driver.findElements(By.css("main button"));
      for (const b of buttons) {
        if ((await b.getText()).trim() === "Certificates") {
          await b.click();
          break;
        }
      }
      const searchInput = await driver.findElement(By.css('input[placeholder*="Search income"]'));
      await searchInput.sendKeys("Income");
      await driver.wait(async () => (await driver.findElements(By.css("main h3"))).length === 1, 4000);
      const title = await driver.findElement(By.css("main h3")).getText();
      if (title !== "Income Certificate") throw new Error(`Expected Income Certificate, got ${title}`);
      return "Filtered 18 services down to Income Certificate";
    });

    await runCase(results, driver, {
      id: "SEL-E2E-013",
      module: "Service Directory",
      category: "Functional E2E",
      name: "Generate checklist and create live application from Service card",
      steps: "Click 'Generate checklist', fill purpose textarea, click 'Create application'",
      expected: "Displays checklist items and 'Application CFA-... created' with AI draft",
      captureScreenshot: true
    }, async () => {
      const checklistBtn = await driver.findElement(By.xpath("//button[contains(., 'Generate checklist')]"));
      await checklistBtn.click();
      await driver.wait(until.elementLocated(By.css("main ul li")), 5000);
      await driver.findElement(By.css("main textarea")).sendKeys("Higher education scholarship verification");
      const createBtn = await driver.findElement(By.xpath("//button[contains(., 'Create application')]"));
      await createBtn.click();
      await driver.wait(async () => {
        const txt = await driver.findElement(By.css("main")).getText();
        return /Application CFA-\d{6} created/.test(txt);
      }, 6000);
      const txt = await driver.findElement(By.css("main")).getText();
      const match = txt.match(/CFA-\d{6}/);
      createdAppId = match ? match[0] : "";
      return `Created ${createdAppId} with AI draft and checklist`;
    });

    // -----------------------------------------------------------------------
    // 6. DOCUMENT ASSISTANT (CHECKLIST + OCR FILE UPLOAD)
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-014",
      module: "Document Assistant",
      category: "Functional E2E",
      name: "Generate checklist and run OCR verification with uploaded file on /documents",
      steps: "Navigate to '/documents', generate checklist, upload PNG file, click 'Verify document'",
      expected: "Renders checklist items and OCR confidence % with 4 Pass/Fix checks",
      captureScreenshot: true
    }, async () => {
      await driver.get(`${servers.baseUrl}/documents`);
      await driver.wait(async () => (await driver.findElements(By.css("main select option"))).length >= 18, 6000);
      await driver.findElement(By.xpath("//button[contains(., 'Generate checklist')]")).click();
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("Required"), 5000);
      const fileInput = await driver.findElement(By.css('input[type="file"][name="document"]'));
      await fileInput.sendKeys(sampleUploadPath);
      await driver.findElement(By.xpath("//button[contains(., 'Verify document')]")).click();
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("% confidence"), 6000);
      return "Checklist generated and OCR verification returned confidence & checks";
    });

    // -----------------------------------------------------------------------
    // 7. AI ASSISTANT (PLAN, TRANSLATE, CHAT, OCR, DELAY, COMPLAINT, VOICE)
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-015",
      module: "AI Assistant",
      category: "Functional E2E",
      name: "Build application plan and translate draft to Hindi",
      steps: "Navigate to '/assistant', enter purpose, click 'Build', then click 'Hindi'",
      expected: "Displays readiness %, 4 steps, draft text, and '[Hindi]' translated text",
      captureScreenshot: true
    }, async () => {
      await driver.get(`${servers.baseUrl}/assistant`);
      await driver.wait(async () => (await driver.findElements(By.css('select[name="serviceId"] option'))).length >= 18, 6000);
      await driver.findElement(By.css('input[name="purpose"]')).sendKeys("College admission income proof");
      await driver.findElement(By.xpath("//button[contains(., 'Build')]")).click();
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("Readiness score"), 6000);
      await driver.findElement(By.xpath("//button[contains(., 'Hindi')]")).click();
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("[Hindi]"), 5000);
      return "Application plan built and translated to Hindi";
    });

    await runCase(results, driver, {
      id: "SEL-E2E-016",
      module: "AI Assistant",
      category: "Functional E2E",
      name: "AI Chatbot, Delay Prediction, and Complaint Draft widgets operate end-to-end",
      steps: "Send chat prompt, run delay risk model, submit complaint draft form",
      expected: "Chat reply, delay risk %, and complaint draft all render in UI",
    }, async () => {
      const chatInput = await driver.findElement(By.css('input[placeholder*="Ask about eligibility"]'));
      await chatInput.sendKeys("How do I apply for income certificate?");
      await scrollClick(driver, await driver.findElement(By.css('input[placeholder*="Ask about eligibility"] + button')));
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("Here is a practical next step"), 6000);

      await scrollClick(driver, await driver.findElement(By.xpath("//button[contains(., 'Run risk model')]")));
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("delay risk:"), 5000);

      const subj = await driver.findElement(By.css('form input[name="subject"]'));
      await driver.executeScript("arguments[0].scrollIntoView({ behavior: 'instant', block: 'center' });", subj);
      await subj.sendKeys("Pending review");
      await driver.findElement(By.css('form input[name="department"]')).sendKeys("Revenue Department");
      await scrollClick(driver, await driver.findElement(By.xpath("//button[contains(., 'Draft complaint')]")));
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("Subject: Pending review"), 5000);
      return "Chat, Delay Prediction, and Complaint Draft all succeeded";
    });

    // -----------------------------------------------------------------------
    // 8. APPLICATION TRACKING & COMPLAINT SUBMISSION
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-017",
      module: "Application Tracking",
      category: "Functional E2E",
      name: "Track created application and verify missing documents to reach Officer review",
      steps: "Open '/tracking', verify CFA application displays, click missing document buttons",
      expected: "All missing docs become verified and status updates to 'Officer review'",
      captureScreenshot: true
    }, async () => {
      // Navigate via SPA header link so in-memory auth header remains intact (reload race is tested in SEL-E2E-010)
      await driver.executeScript("window.scrollTo({ top: 0, behavior: 'instant' });");
      await scrollClick(driver, await driver.findElement(By.css('header a[href="/tracking"]')));
      await driver.wait(until.urlContains("/tracking"), 5000);
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes(createdAppId || "CFA-"), 6000);
      for (let i = 0; i < 4; i++) {
        const missingBtns = await driver.findElements(By.xpath("//button[contains(., 'missing')]"));
        if (missingBtns.length === 0) break;
        await scrollClick(driver, missingBtns[0]);
        await driver.sleep(350);
      }
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("Officer review"), 5000);
      return `${createdAppId} verified all documents and transitioned to Officer review`;
    });

    await runCase(results, driver, {
      id: "SEL-E2E-018",
      module: "Application Tracking",
      category: "Functional E2E",
      name: "Generate complaint draft and submit formal complaint on /tracking",
      steps: "Fill Complaint assistant + Submit complaint forms and submit both",
      expected: "Displays 'Complaint CMP-... acknowledged and attached to your record.'",
      captureScreenshot: true
    }, async () => {
      const subjectInputs = await driver.findElements(By.css('input[name="subject"]'));
      const deptInputs = await driver.findElements(By.css('input[name="department"]'));
      await driver.executeScript("arguments[0].scrollIntoView({ behavior: 'instant', block: 'center' });", subjectInputs[0]);
      await subjectInputs[0].sendKeys("Counter delay");
      await deptInputs[0].sendKeys("Revenue Department");
      await scrollClick(driver, await driver.findElement(By.xpath("//button[contains(., 'Generate draft')]")));
      await driver.wait(async () => (await driver.findElement(By.css("main")).getText()).includes("Subject: Counter delay"), 5000);

      if (subjectInputs.length > 1) {
        await driver.executeScript("arguments[0].scrollIntoView({ behavior: 'instant', block: 'center' });", subjectInputs[1]);
        await subjectInputs[1].sendKeys("Counter delay final");
        await deptInputs[1].sendKeys("Revenue Department");
      }
      await scrollClick(driver, await driver.findElement(By.xpath("//button[contains(., 'Submit complaint')]")));
      await driver.wait(async () => {
        const txt = await driver.findElement(By.css("main")).getText();
        return /Complaint CMP-\d{5} acknowledged/.test(txt);
      }, 6000);
      return "Complaint draft generated and CMP complaint acknowledged";
    });

    await runCase(results, driver, {
      id: "SEL-E2E-019",
      module: "Application Tracking",
      category: "UI/UX Defect",
      name: "Complaint assistant and Submit complaint forms share synced subject/department state",
      steps: "Check whether TrackingPage uses a single unified complaint state instead of duplicate inputs",
      expected: "Submitting Complaint assistant populates Submit complaint fields automatically",
      severity: "P1",
      recommendation: "Unify the draft & submit complaint state in TrackingPage so users do not re-type subject and department."
    }, async () => {
      const subjectInputs = await driver.findElements(By.css('input[name="subject"]'));
      const val1 = await subjectInputs[0].getAttribute("value");
      if (subjectInputs.length === 1) {
        if (!val1) throw new Error("Unified complaint subject input is empty");
        return `Unified single complaint form verified ('${val1}')`;
      }
      const val2 = await subjectInputs[1].getAttribute("value");
      if (val1 !== val2) {
        throw new Error(`Disconnected duplicate complaint forms: Draft has '${val1}' while Submit has '${val2}'`);
      }
      return "Complaint forms synced";
    });

    // -----------------------------------------------------------------------
    // 9. LOGOUT, ADMIN LOGIN & ADMIN PANEL CHECK
    // -----------------------------------------------------------------------
    await runCase(results, driver, {
      id: "SEL-E2E-020",
      module: "Auth & Admin Role",
      category: "Functional E2E",
      name: "Logout clears session and demo Admin login succeeds",
      steps: "Click Logout, sign in with admin@civicflow.ai / Admin@123",
      expected: "Logs out cleanly and Admin signs in to 'Welcome, Civic Admin'",
      captureScreenshot: true
    }, async () => {
      await driver.executeScript("window.scrollTo({ top: 0, behavior: 'instant' });");
      await scrollClick(driver, await driver.findElement(By.xpath("//header//button[contains(., 'Logout')]")));
      await driver.wait(until.urlContains("/auth"), 5000);
      await driver.findElement(By.xpath("//button[contains(., 'Login')]")).click();
      await driver.findElement(By.css('input[name="email"]')).sendKeys("admin@civicflow.ai");
      await driver.findElement(By.css('input[name="password"]')).sendKeys("Admin@123");
      await driver.findElement(By.css("form button.neon-button")).click();
      await driver.wait(until.urlContains("/dashboard"), 6000);
      await driver.wait(async () => (await driver.findElement(By.css("h1")).getText()).includes("Civic Admin"), 5000);
      return "Logout and Admin login verified";
    });

    await runCase(results, driver, {
      id: "SEL-E2E-021",
      module: "Auth & Admin Role",
      category: "Feature Completeness",
      name: "Advertised Role-based Admin panel is accessible at /admin",
      steps: "Navigate to '/admin' while logged in as Civic Admin",
      expected: "Renders Admin queue metrics & department SLA dashboard",
      severity: "P1",
      recommendation: "Add an AdminPage component at /admin wired to GET /api/admin/overview."
    }, async () => {
      await driver.get(`${servers.baseUrl}/admin`);
      await driver.wait(async () => {
        const txt = await driver.executeScript("return document.querySelector('main')?.innerText || '';");
        return txt.includes("Admin Operations") && txt.includes("Department SLA queues");
      }, 6000);
      return "Admin panel and 18 department SLA queues rendered";
    });
  } finally {
    if (driver) await driver.quit().catch(() => {});
    await servers.stop();
  }

  console.log("\nGenerating Excel analysis report...");
  const summary = await generateExcelReport({
    results,
    metadata: {
      executedAt: new Date().toISOString(),
      browser: browserLabel,
      baseUrl: servers.baseUrl,
      apiBaseUrl: servers.apiBaseUrl
    },
    reportsDir: REPORTS_DIR
  });

  console.log("\n============================================================");
  console.log(`Selenium E2E Complete: ${summary.passed}/${summary.total} PASSED (${summary.passRate}%), ${summary.failed} FAILED`);
  console.log(`Excel Report (Latest):      ${summary.latestPath}`);
  console.log(`Excel Report (Timestamped): ${summary.timestampedPath}`);
  console.log("============================================================");
  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Selenium E2E Runner Fatal Error:", err);
  process.exit(1);
});
