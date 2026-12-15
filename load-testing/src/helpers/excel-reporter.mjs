import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";

export async function generateLoadExcelReport({ summary, perEndpoint, timeSeries, metadata, reportsDir }) {
  fs.mkdirSync(reportsDir, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CivicFlow Load Testing";
  workbook.created = new Date();

  // =========================================================================
  // SHEET 1: Load Test Summary
  // =========================================================================
  const summarySheet = workbook.addWorksheet("Baseline Load Summary", {
    views: [{ showGridLines: true }]
  });
  summarySheet.columns = [{ width: 32 }, { width: 22 }, { width: 30 }, { width: 26 }];

  summarySheet.mergeCells("A1:D1");
  const title = summarySheet.getCell("A1");
  title.value = "CivicFlow AI — Baseline / Load Test Analysis Report";
  title.font = { size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(1).height = 34;

  summarySheet.mergeCells("A2:D2");
  const sub = summarySheet.getCell("A2");
  sub.value = `Executed: ${metadata.executedAt} | Virtual Users: ${metadata.virtualUsers} | Duration: ${metadata.durationSec}s | Target: ${metadata.baseUrl}`;
  sub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  summarySheet.getRow(2).height = 22;

  const kpiRows = [
    ["Concurrent Virtual Users (VUs)", metadata.virtualUsers, "Requests Per Second (RPS)", summary.rps],
    ["Test Duration (seconds)", Number(summary.elapsedSec.toFixed(2)), "Total Requests Sent", summary.totalRequests],
    ["Successful Requests (2xx/3xx)", summary.successCount, "Failed Requests (4xx/5xx/Net)", summary.errorCount],
    ["Error Rate (%)", summary.errorRatePct, "Throughput (MB/sec)", summary.mbPerSec],
    ["Min Response Time (ms)", summary.minMs, "Average Response Time (ms)", summary.avgMs],
    ["Median P50 Response Time (ms)", summary.p50Ms, "P95 Response Time (ms)", summary.p95Ms],
    ["P99 Response Time (ms)", summary.p99Ms, "Max Response Time (ms)", summary.maxMs]
  ];

  summarySheet.getCell("A3").value = "Core Performance KPIs";
  summarySheet.getCell("A3").font = { bold: true, size: 12 };
  summarySheet.getRow(3).height = 24;

  kpiRows.forEach(([k1, v1, k2, v2], i) => {
    const row = summarySheet.getRow(4 + i);
    row.values = [k1, v1, k2, v2];
    row.getCell(1).font = { bold: true, color: { argb: "FF1E293B" } };
    row.getCell(3).font = { bold: true, color: { argb: "FF1E293B" } };
    row.getCell(2).font = { bold: true, size: 11 };
    row.getCell(4).font = { bold: true, size: 11 };
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      row.getCell(c).border = {
        top: { style: "thin", color: { argb: "FFCBD5E1" } },
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
        left: { style: "thin", color: { argb: "FFCBD5E1" } },
        right: { style: "thin", color: { argb: "FFCBD5E1" } }
      };
    }
  });

  // =========================================================================
  // SHEET 2: Per-Endpoint Breakdown
  // =========================================================================
  const epSheet = workbook.addWorksheet("Endpoint Breakdown", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  epSheet.columns = [
    { header: "Endpoint", key: "endpoint", width: 28 },
    { header: "Requests", key: "count", width: 14 },
    { header: "Success", key: "success", width: 14 },
    { header: "Failures", key: "errors", width: 14 },
    { header: "RPS", key: "rps", width: 12 },
    { header: "Min (ms)", key: "minMs", width: 12 },
    { header: "Avg (ms)", key: "avgMs", width: 12 },
    { header: "P95 (ms)", key: "p95Ms", width: 12 },
    { header: "P99 (ms)", key: "p99Ms", width: 12 },
    { header: "Max (ms)", key: "maxMs", width: 12 }
  ];
  const epHeader = epSheet.getRow(1);
  epHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  epHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };
  for (const row of perEndpoint) {
    epSheet.addRow(row);
  }

  // =========================================================================
  // SHEET 3: Per-Second Time Series (1s Buckets)
  // =========================================================================
  const tsSheet = workbook.addWorksheet("Per-Second Time Series", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  tsSheet.columns = [
    { header: "Second", key: "second", width: 12 },
    { header: "Requests/sec (RPS)", key: "rps", width: 20 },
    { header: "Errors", key: "errors", width: 12 },
    { header: "Avg Latency (ms)", key: "avgMs", width: 18 },
    { header: "Min Latency (ms)", key: "minMs", width: 18 },
    { header: "Max Latency (ms)", key: "maxMs", width: 18 }
  ];
  const tsHeader = tsSheet.getRow(1);
  tsHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  tsHeader.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  for (const bucket of timeSeries) {
    tsSheet.addRow(bucket);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const timestampedPath = path.join(reportsDir, `CivicFlow_Load_Test_${stamp}.xlsx`);
  const latestPath = path.join(reportsDir, "CivicFlow_Load_Test_Latest.xlsx");

  await workbook.xlsx.writeFile(timestampedPath);
  await workbook.xlsx.writeFile(latestPath);

  return { timestampedPath, latestPath };
}
