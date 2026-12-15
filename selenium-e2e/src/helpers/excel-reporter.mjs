import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";

export async function generateExcelReport({ results, metadata, reportsDir }) {
  fs.mkdirSync(reportsDir, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CivicFlow QA Automation";
  workbook.created = new Date();

  const total = results.length;
  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  const passRate = total ? Number(((passed / total) * 100).toFixed(1)) : 0;
  const totalDurationMs = results.reduce((sum, r) => sum + (r.durationMs || 0), 0);

  // =========================================================================
  // SHEET 1: Executive Summary & KPI Dashboard
  // =========================================================================
  const summarySheet = workbook.addWorksheet("Executive Summary", {
    views: [{ showGridLines: true }]
  });

  summarySheet.columns = [
    { width: 28 },
    { width: 22 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 42 }
  ];

  summarySheet.mergeCells("A1:G1");
  const titleCell = summarySheet.getCell("A1");
  titleCell.value = "CivicFlow AI — Selenium End-to-End Test Analysis Report";
  titleCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(1).height = 34;

  summarySheet.mergeCells("A2:G2");
  const subCell = summarySheet.getCell("A2");
  subCell.value = `Executed: ${metadata.executedAt} | Browser: ${metadata.browser} | Web URL: ${metadata.baseUrl} | API: ${metadata.apiBaseUrl}`;
  subCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF334155" } };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  summarySheet.getRow(2).height = 22;

  // KPI Table
  const kpis = [
    ["Total Test Cases Executed", { formula: `COUNTA('Test Execution Details'!A2:A${total + 1})` }, "Deployable Verdict", failed === 0 ? "DEPLOYABLE" : "CONDITIONAL (FIX FAILURES)"],
    ["Passed", { formula: `COUNTIF('Test Execution Details'!G2:G${total + 1},"PASS")` }, "Execution Duration (sec)", Number((totalDurationMs / 1000).toFixed(2))],
    ["Failed / Defects Caught", { formula: `COUNTIF('Test Execution Details'!G2:G${total + 1},"FAIL")` }, "Platform", `${process.platform} (${process.arch})`],
    ["Pass Rate (%)", { formula: `IF(B4=0,0,ROUND((B5/B4)*100,1))` }, "Observed Static Summary", `${passed}/${total} (${passRate}%)`]
  ];

  summarySheet.getCell("A3").value = "Key Metrics";
  summarySheet.getCell("A3").font = { bold: true, size: 12 };
  summarySheet.getRow(3).height = 24;

  kpis.forEach(([k1, v1, k2, v2], idx) => {
    const rowNum = 4 + idx;
    const row = summarySheet.getRow(rowNum);
    row.getCell(1).value = k1;
    row.getCell(1).font = { bold: true, color: { argb: "FF1E293B" } };
    row.getCell(2).value = v1;
    row.getCell(2).font = { bold: true, size: 11 };
    row.getCell(4).value = k2;
    row.getCell(4).font = { bold: true, color: { argb: "FF1E293B" } };
    row.getCell(5).value = v2;
    row.getCell(5).font = { bold: true };
    for (const c of [1, 2, 4, 5]) {
      row.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      row.getCell(c).border = {
        top: { style: "thin", color: { argb: "FFCBD5E1" } },
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
        left: { style: "thin", color: { argb: "FFCBD5E1" } },
        right: { style: "thin", color: { argb: "FFCBD5E1" } }
      };
    }
  });

  // Module Breakdown Header
  summarySheet.getCell("A10").value = "Module-by-Module Execution Analysis";
  summarySheet.getCell("A10").font = { bold: true, size: 12 };
  summarySheet.getRow(10).height = 24;

  const modHeaderRow = summarySheet.getRow(11);
  ["Module", "Total Cases", "Passed", "Failed", "Pass Rate %", "Avg Duration (ms)", "Module Health"].forEach((h, i) => {
    const cell = modHeaderRow.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };
    cell.alignment = { horizontal: i === 0 || i === 6 ? "left" : "center", vertical: "middle" };
  });
  modHeaderRow.height = 24;

  const modules = Array.from(new Set(results.map((r) => r.module)));
  modules.forEach((mod, idx) => {
    const modItems = results.filter((r) => r.module === mod);
    const mTotal = modItems.length;
    const mPass = modItems.filter((r) => r.status === "PASS").length;
    const mFail = modItems.filter((r) => r.status === "FAIL").length;
    const mRate = Number(((mPass / mTotal) * 100).toFixed(1));
    const mAvgMs = Math.round(modItems.reduce((s, r) => s + (r.durationMs || 0), 0) / mTotal);
    const health = mFail === 0 ? "Healthy (100%)" : `${mFail} Defect(s) Found`;

    const row = summarySheet.getRow(12 + idx);
    row.values = [mod, mTotal, mPass, mFail, mRate, mAvgMs, health];
    row.getCell(5).numFmt = '0.0"%"';
    row.eachCell((cell, colNumber) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } }
      };
      if (colNumber >= 2 && colNumber <= 6) cell.alignment = { horizontal: "center" };
    });
    const healthCell = row.getCell(7);
    healthCell.font = { bold: true, color: { argb: mFail === 0 ? "FF166534" : "FF991B1B" } };
    healthCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: mFail === 0 ? "FFDCFCE7" : "FFFEE2E2" } };
  });

  // =========================================================================
  // SHEET 2: Detailed Test Execution
  // =========================================================================
  const detailSheet = workbook.addWorksheet("Test Execution Details", {
    views: [{ state: "frozen", ySplit: 1 }]
  });

  detailSheet.columns = [
    { header: "TC ID", key: "id", width: 16 },
    { header: "Module", key: "module", width: 22 },
    { header: "Category", key: "category", width: 16 },
    { header: "Test Case Name", key: "name", width: 34 },
    { header: "Steps / Verification", key: "steps", width: 44 },
    { header: "Expected Result", key: "expected", width: 38 },
    { header: "Status", key: "status", width: 12 },
    { header: "Actual Result", key: "actual", width: 44 },
    { header: "Duration (ms)", key: "durationMs", width: 15 },
    { header: "Route / URL", key: "url", width: 28 },
    { header: "Screenshot", key: "screenshot", width: 30 }
  ];

  const detailHeader = detailSheet.getRow(1);
  detailHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  detailHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  detailHeader.height = 24;

  results.forEach((item) => {
    const row = detailSheet.addRow(item);
    row.alignment = { wrapText: true, vertical: "top" };
    const statusCell = row.getCell("status");
    statusCell.font = { bold: true, color: { argb: item.status === "PASS" ? "FF166534" : "FF991B1B" } };
    statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: item.status === "PASS" ? "FFDCFCE7" : "FFFEE2E2" } };
    statusCell.alignment = { horizontal: "center", vertical: "top" };
  });

  detailSheet.autoFilter = {
    from: "A1",
    to: `K${results.length + 1}`
  };

  // =========================================================================
  // SHEET 3: Defect & UI/UX Analysis
  // =========================================================================
  const defectSheet = workbook.addWorksheet("Defect & UIUX Analysis", {
    views: [{ state: "frozen", ySplit: 1 }]
  });

  defectSheet.columns = [
    { header: "TC ID", key: "id", width: 16 },
    { header: "Severity", key: "severity", width: 12 },
    { header: "Module", key: "module", width: 22 },
    { header: "Observed Defect / Gap", key: "defect", width: 48 },
    { header: "Expected Behavior", key: "expected", width: 38 },
    { header: "Recommended Fix", key: "recommendation", width: 48 },
    { header: "Screenshot", key: "screenshot", width: 30 }
  ];

  const defectHeader = defectSheet.getRow(1);
  defectHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  defectHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF991B1B" } };
  defectHeader.height = 24;

  const defects = results.filter((r) => r.status === "FAIL");
  if (defects.length === 0) {
    defectSheet.addRow({
      id: "NONE",
      severity: "N/A",
      module: "All",
      defect: "No defects encountered during Selenium E2E run.",
      expected: "All assertions passed",
      recommendation: "Proceed to staging/production verification.",
      screenshot: ""
    });
  } else {
    defects.forEach((d) => {
      const row = defectSheet.addRow({
        id: d.id,
        severity: d.severity || "P1",
        module: d.module,
        defect: d.actual,
        expected: d.expected,
        recommendation: d.recommendation || "Review component and add validation/UI handling.",
        screenshot: d.screenshot || ""
      });
      row.alignment = { wrapText: true, vertical: "top" };
      const sevCell = row.getCell("severity");
      sevCell.font = { bold: true, color: { argb: d.severity === "P0" ? "FF991B1B" : "FF92400E" } };
      sevCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: d.severity === "P0" ? "FFFEE2E2" : "FFFEF3C7" } };
    });
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const timestampedPath = path.join(reportsDir, `CivicFlow_Selenium_E2E_${stamp}.xlsx`);
  const latestPath = path.join(reportsDir, "CivicFlow_Selenium_E2E_Latest.xlsx");

  await workbook.xlsx.writeFile(timestampedPath);
  await workbook.xlsx.writeFile(latestPath);

  return { timestampedPath, latestPath, total, passed, failed, passRate, totalDurationMs };
}
