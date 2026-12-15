import { run } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const ExcelJS = require(path.join(ROOT_DIR, "selenium-e2e", "node_modules", "exceljs"));

const TEST_FILES = [
  path.join(__dirname, "unit.test.mjs"),
  path.join(__dirname, "validation.test.mjs"),
  path.join(__dirname, "functional.test.mjs"),
  path.join(__dirname, "ui-ux.test.mjs"),
  path.join(__dirname, "deploy.test.mjs")
];

const SUITE_META = {
  "TC-UNIT": { category: "Unit Testing", sheet: "Unit (30)" },
  "TC-VAL": { category: "Validation & Security", sheet: "Validation & Security (30)" },
  "TC-FUNC": { category: "Functional Testing", sheet: "Functional E2E (30)" },
  "TC-UIUX": { category: "UI/UX & Bundle", sheet: "UI-UX & Bundle (28)" },
  "TC-DEP": { category: "Deployment Readiness", sheet: "Deploy Readiness (12)" }
};

function parseTestCase(rawName, durationMs, status) {
  const match = rawName.match(/^(TC-[A-Z]+-\d+):\s*(.+)$/);
  if (!match) return null;
  const id = match[1];
  const prefix = id.split("-").slice(0, 2).join("-");
  const meta = SUITE_META[prefix] || { category: "General", sheet: "Other" };
  return {
    id,
    category: meta.category,
    sheet: meta.sheet,
    name: match[2].trim(),
    status,
    durationMs: Number((durationMs || 0).toFixed(2))
  };
}

async function runAllNodeSuites() {
  const cases = [];
  await new Promise((resolve, reject) => {
    const stream = run({ files: TEST_FILES });
    stream.on("test:pass", (data) => {
      if (data.nesting === 1 || /^TC-[A-Z]+-\d+:/.test(data.name)) {
        const parsed = parseTestCase(data.name, data.details?.duration_ms, "PASS");
        if (parsed) cases.push(parsed);
      }
    });
    stream.on("test:fail", (data) => {
      if (data.nesting === 1 || /^TC-[A-Z]+-\d+:/.test(data.name)) {
        const parsed = parseTestCase(data.name, data.details?.duration_ms, "FAIL");
        if (parsed) cases.push(parsed);
      }
    });
    stream.on("end", resolve);
    stream.on("error", reject);
    stream.resume();
  });

  cases.sort((a, b) => a.id.localeCompare(b.id));
  return cases;
}

async function readSeleniumCases() {
  const xlsxPath = path.join(ROOT_DIR, "selenium-e2e", "reports", "CivicFlow_Selenium_E2E_Latest.xlsx");
  if (!fs.existsSync(xlsxPath)) return [];
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsxPath);
  const sheet = wb.getWorksheet("Test Execution Details");
  if (!sheet) return [];
  const rows = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const v = row.values;
    if (!v[1]) return;
    rows.push({
      id: String(v[1]),
      category: "Selenium Web E2E",
      module: String(v[2] || ""),
      name: String(v[4] || ""),
      steps: String(v[5] || ""),
      expected: String(v[6] || ""),
      status: String(v[7] || ""),
      actual: String(v[8] || ""),
      durationMs: Number(v[9] || 0),
      url: String(v[10] || ""),
      screenshot: String(v[11] || "")
    });
  });
  return rows;
}

async function readLoadMetrics() {
  const xlsxPath = path.join(ROOT_DIR, "load-testing", "reports", "CivicFlow_Load_Test_Latest.xlsx");
  if (!fs.existsSync(xlsxPath)) return { kpis: [], endpoints: [] };
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsxPath);
  const kpis = [];
  const sum = wb.getWorksheet("Baseline Load Summary");
  if (sum) {
    for (let r = 4; r <= 10; r++) {
      const row = sum.getRow(r);
      kpis.push([row.getCell(1).value, row.getCell(2).value, row.getCell(3).value, row.getCell(4).value]);
    }
  }
  const endpoints = [];
  const ep = wb.getWorksheet("Endpoint Breakdown");
  if (ep) {
    ep.eachRow((row, idx) => {
      if (idx === 1) return;
      endpoints.push(row.values.slice(1));
    });
  }
  return { kpis, endpoints };
}

function styleHeader(row, bgHex = "FF0F172A") {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgHex } };
  row.height = 24;
}

function addStatusStyle(cell, status) {
  const isPass = status === "PASS";
  cell.font = { bold: true, color: { argb: isPass ? "FF166534" : status === "READY" ? "FF1E40AF" : "FF991B1B" } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: isPass ? "FFDCFCE7" : status === "READY" ? "FFDBEAFE" : "FFFEE2E2" } };
  cell.alignment = { horizontal: "center", vertical: "top" };
}

async function main() {
  console.log("Running all 130 Node test cases & reading Selenium/Load reports...");
  const nodeCases = await runAllNodeSuites();
  const seleniumCases = await readSeleniumCases();
  const loadData = await readLoadMetrics();

  const allExecuted = [
    ...nodeCases.map((c) => ({
      id: c.id,
      category: c.category,
      module: c.sheet.replace(/\s*\(\d+\)$/, ""),
      name: c.name,
      expected: "Passes assertion without error",
      status: c.status,
      actual: c.status === "PASS" ? "Passed in automated execution" : "Failed assertion",
      durationMs: c.durationMs
    })),
    ...seleniumCases.map((s) => ({
      id: s.id,
      category: "Selenium Web E2E",
      module: s.module,
      name: s.name,
      expected: s.expected,
      status: s.status,
      actual: s.actual,
      durationMs: s.durationMs
    }))
  ];

  const passedCount = allExecuted.filter((x) => x.status === "PASS").length;
  const failedCount = allExecuted.filter((x) => x.status !== "PASS").length;

  const wb = new ExcelJS.Workbook();
  wb.creator = "CivicFlow AI QA Suite";
  wb.created = new Date();

  // 1. Executive Summary
  const exec = wb.addWorksheet("Executive Summary");
  exec.columns = [{ width: 32 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 22 }, { width: 36 }];
  exec.mergeCells("A1:F1");
  const title = exec.getCell("A1");
  title.value = "CivicFlow AI — Master QA Test Cases & Results Workbook";
  title.font = { size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  exec.getRow(1).height = 34;

  exec.mergeCells("A2:F2");
  exec.getCell("A2").value = `Generated: ${new Date().toISOString()} | Total Executed Test Cases: ${allExecuted.length} | Passed: ${passedCount} | Failed: ${failedCount}`;
  exec.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  exec.getRow(2).height = 22;

  const sumHeader = exec.getRow(4);
  sumHeader.values = ["Test Suite", "Total Cases", "Passed", "Failed", "Pass Rate %", "Worksheet Tab"];
  styleHeader(sumHeader, "FF0F766E");

  const suiteGroups = [
    ["Unit Testing", "Unit (30)", nodeCases.filter((c) => c.id.startsWith("TC-UNIT"))],
    ["Validation & Security", "Validation & Security (30)", nodeCases.filter((c) => c.id.startsWith("TC-VAL"))],
    ["Functional Testing (E2E API)", "Functional E2E (30)", nodeCases.filter((c) => c.id.startsWith("TC-FUNC"))],
    ["UI/UX, Accessibility & Bundle", "UI-UX & Bundle (28)", nodeCases.filter((c) => c.id.startsWith("TC-UIUX"))],
    ["Deployment Readiness", "Deploy Readiness (12)", nodeCases.filter((c) => c.id.startsWith("TC-DEP"))],
    ["Selenium Web E2E (Headless Chrome)", "Selenium Web E2E (21)", seleniumCases]
  ];

  suiteGroups.forEach(([label, tabName, items], idx) => {
    const p = items.filter((i) => i.status === "PASS").length;
    const f = items.length - p;
    const rate = items.length ? Number(((p / items.length) * 100).toFixed(1)) : 0;
    const row = exec.getRow(5 + idx);
    row.values = [label, items.length, p, f, rate, tabName];
    row.getCell(5).numFmt = '0.0"%"';
  });

  const totalRow = exec.getRow(5 + suiteGroups.length);
  totalRow.values = [
    "TOTAL EXECUTED TEST CASES",
    { formula: `SUM(B5:B${4 + suiteGroups.length})` },
    { formula: `SUM(C5:C${4 + suiteGroups.length})` },
    { formula: `SUM(D5:D${4 + suiteGroups.length})` },
    Number(((passedCount / allExecuted.length) * 100).toFixed(1)),
    "All Test Cases (151)"
  ];
  totalRow.font = { bold: true };
  totalRow.getCell(5).numFmt = '0.0"%"';

  // 2. All Executed Test Cases (151 rows!)
  const allSheet = wb.addWorksheet("All Test Cases (151)", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  allSheet.columns = [
    { header: "TC ID", key: "id", width: 16 },
    { header: "Category", key: "category", width: 24 },
    { header: "Module", key: "module", width: 22 },
    { header: "Test Case Name", key: "name", width: 58 },
    { header: "Expected Result", key: "expected", width: 38 },
    { header: "Status", key: "status", width: 12 },
    { header: "Actual Result", key: "actual", width: 42 },
    { header: "Duration (ms)", key: "durationMs", width: 15 }
  ];
  styleHeader(allSheet.getRow(1));
  for (const item of allExecuted) {
    const row = allSheet.addRow(item);
    row.alignment = { wrapText: true, vertical: "top" };
    addStatusStyle(row.getCell("status"), item.status);
  }
  allSheet.autoFilter = { from: "A1", to: `H${allExecuted.length + 1}` };

  // 3..7. Individual Category Sheets for Node Suites
  for (const [, sheetName, items] of suiteGroups.slice(0, 5)) {
    const ws = wb.addWorksheet(sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = [
      { header: "TC ID", key: "id", width: 16 },
      { header: "Category", key: "category", width: 24 },
      { header: "Test Case Description", key: "name", width: 68 },
      { header: "Status", key: "status", width: 12 },
      { header: "Duration (ms)", key: "durationMs", width: 15 }
    ];
    styleHeader(ws.getRow(1), "FF0F766E");
    for (const item of items) {
      const row = ws.addRow(item);
      row.alignment = { wrapText: true, vertical: "top" };
      addStatusStyle(row.getCell("status"), item.status);
    }
  }

  // 8. Selenium Web E2E Sheet
  const selSheet = wb.addWorksheet("Selenium Web E2E (21)", { views: [{ state: "frozen", ySplit: 1 }] });
  selSheet.columns = [
    { header: "TC ID", key: "id", width: 15 },
    { header: "Module", key: "module", width: 22 },
    { header: "Test Case Name", key: "name", width: 36 },
    { header: "Steps", key: "steps", width: 44 },
    { header: "Expected Result", key: "expected", width: 38 },
    { header: "Status", key: "status", width: 12 },
    { header: "Actual Result", key: "actual", width: 44 },
    { header: "Duration (ms)", key: "durationMs", width: 15 },
    { header: "Screenshot", key: "screenshot", width: 28 }
  ];
  styleHeader(selSheet.getRow(1), "FF0F172A");
  for (const s of seleniumCases) {
    const row = selSheet.addRow(s);
    row.alignment = { wrapText: true, vertical: "top" };
    addStatusStyle(row.getCell("status"), s.status);
  }

  // 9. Load Test & Appium Mobile Summary
  const loadSheet = wb.addWorksheet("Load Test & Appium");
  loadSheet.columns = [{ width: 32 }, { width: 22 }, { width: 30 }, { width: 28 }];
  loadSheet.getCell("A1").value = "Baseline Load Test (100 Virtual Users x 60s)";
  loadSheet.getCell("A1").font = { bold: true, size: 13 };
  loadData.kpis.forEach((r, i) => {
    loadSheet.getRow(3 + i).values = r;
  });

  const epStart = 12;
  loadSheet.getCell(`A${epStart - 1}`).value = "Per-Endpoint Load Breakdown";
  loadSheet.getCell(`A${epStart - 1}`).font = { bold: true, size: 12 };
  const epHdr = loadSheet.getRow(epStart);
  epHdr.values = ["Endpoint", "Requests", "Success", "Failures", "RPS", "Min (ms)", "Avg (ms)", "P95 (ms)", "P99 (ms)", "Max (ms)"];
  styleHeader(epHdr, "FF0F766E");
  loadData.endpoints.forEach((r, i) => {
    loadSheet.getRow(epStart + 1 + i).values = r;
  });

  const reportsDir = path.join(ROOT_DIR, "reports");
  fs.mkdirSync(reportsDir, { recursive: true });
  const outPath = path.join(reportsDir, "CivicFlow_All_Test_Cases_Report.xlsx");
  await wb.xlsx.writeFile(outPath);

  console.log(`\nMaster Excel saved: ${outPath}`);
  console.log(`Executed Test Cases: ${allExecuted.length} (${passedCount} PASS, ${failedCount} FAIL)`);
  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Failed to generate master Excel report:", err);
  process.exit(1);
});
