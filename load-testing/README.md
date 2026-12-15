# CivicFlow AI — Baseline / Load Testing Suite

Runs **100 concurrent virtual users** continuously for **1 minute (60 seconds)** against the CivicFlow API, measuring Requests per Second (RPS) and Response Time percentiles (`Min`, `Average`, `P50`, `P95`, `P99`, `Max`), and generates a multi-sheet Excel analysis workbook.

## Run Baseline Load Test (100 Virtual Users, 60 Seconds)

```powershell
cd load-testing
npm install
npm run test:load
```

Quick smoke check (25 VUs, 15s):
```powershell
npm run test:load:quick
```

## Generated Excel Report
- `reports/CivicFlow_Load_Test_Latest.xlsx` (Baseline Load Summary, Endpoint Breakdown, and 1-second RPS/Latency Time Series)
