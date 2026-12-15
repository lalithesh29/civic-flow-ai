# CivicFlow AI — Selenium Web E2E & Excel Report Suite

Standalone Node.js Selenium WebDriver test suite for the complete **CivicFlow AI** web application, generating a multi-sheet Excel analysis workbook (`.xlsx`).

## Setup & Run

```powershell
cd selenium-e2e
npm install
npm run test:e2e
```

To run with Microsoft Edge instead of Chrome:

```powershell
npm run test:e2e:edge
```

## Generated Outputs

- `reports/CivicFlow_Selenium_E2E_Latest.xlsx` & timestamped `.xlsx` reports containing:
  1. **Executive Summary**: KPI cards with live Excel formulas (`COUNTA`, `COUNTIF`), deployable verdict, and module-by-module health breakdown.
  2. **Test Execution Details**: All 21 end-to-end Selenium cases with steps, expected/actual results, durations, URLs, and screenshot paths.
  3. **Defect & UIUX Analysis**: Categorized failures with P0/P1/P2 severity and recommended fixes.
- `screenshots/`: Captured PNG evidence for key journeys and failures.
