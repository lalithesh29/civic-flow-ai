import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";

export async function generateMobileExcelReport({ results, metadata, reportsDir }) {
  fs.mkdirSync(reportsDir, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CivicFlow Mobile QA Automation";
  workbook.created = new Date();

  const total = results.length;
  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  const passRate = total ? Number(((passed / total) * 100).toFixed(1)) : 0;

  const summarySheet = workbook.addWorksheet("Mobile Executive Summary");
  summarySheet.columns = [{ width: 32 }, { width: 24 }, { width: 24 }, { width: 42 }];

  summarySheet.mergeCells("A1:D1");
  const title = summarySheet.getCell("A1");
  title.value = "CivicFlow AI — Appium Mobile E2E Test Analysis Report";
  title.font = { size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  summarySheet.getRow(1).height = 32;

  summarySheet.mergeCells("A2:D2");
  summarySheet.getCell("A2").value = `Executed: ${metadata.executedAt} | App: ${metadata.appPackage} | Device: ${metadata.deviceName}`;
  summarySheet.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };

  summarySheet.addRow([]);
  summarySheet.addRow(["Total Mobile Tests", { formula: `COUNTA('Mobile Test Details'!A2:A${total + 1})` }, "Observed Pass Rate", `${passed}/${total} (${passRate}%)`]);
  summarySheet.addRow(["Passed", { formula: `COUNTIF('Mobile Test Details'!F2:F${total + 1},"PASS")` }, "Appium Endpoint", metadata.appiumUrl]);
  summarySheet.addRow(["Failed", { formula: `COUNTIF('Mobile Test Details'!F2:F${total + 1},"FAIL")` }, "Verdict", failed === 0 ? "MOBILE READY" : "NEEDS FIXES"]);

  const detailSheet = workbook.addWorksheet("Mobile Test Details", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  detailSheet.columns = [
    { header: "TC ID", key: "id", width: 15 },
    { header: "Module", key: "module", width: 22 },
    { header: "Test Case", key: "name", width: 34 },
    { header: "Steps", key: "steps", width: 42 },
    { header: "Expected Result", key: "expected", width: 36 },
    { header: "Status", key: "status", width: 12 },
    { header: "Actual Result", key: "actual", width: 42 },
    { header: "Duration (ms)", key: "durationMs", width: 15 },
    { header: "Screenshot", key: "screenshot", width: 28 }
  ];

  const headerRow = detailSheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };

  for (const r of results) {
    const row = detailSheet.addRow(r);
    row.alignment = { wrapText: true, vertical: "top" };
    const statusCell = row.getCell("status");
    statusCell.font = { bold: true, color: { argb: r.status === "PASS" ? "FF166534" : "FF991B1B" } };
    statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: r.status === "PASS" ? "FFDCFCE7" : "FFFEE2E2" } };
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const timestampedPath = path.join(reportsDir, `CivicFlow_Appium_Mobile_${stamp}.xlsx`);
  const latestPath = path.join(reportsDir, "CivicFlow_Appium_Mobile_Latest.xlsx");

  await workbook.xlsx.writeFile(timestampedPath);
  await workbook.xlsx.writeFile(latestPath);
  return { timestampedPath, latestPath, total, passed, failed, passRate };
}
