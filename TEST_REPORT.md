# CivicFlow AI (`CIVICFLOW-main`) — QA Test Report, Load Baseline & Deployable Status

## 1. Executive Summary & Deployable Status

| Dimension | Status | Details |
| :--- | :--- | :--- |
| **Overall Deployable Verdict** | **PASS — READY FOR DEPLOYMENT** | All **130/130** automated Node tests, **21/21** Selenium WebDriver E2E tests, and **134,022/134,022** Baseline Load requests pass with **0 failures**. Set production `JWT_SECRET`, `DATABASE_URL`, and `OPENROUTER_API_KEY` in host environment before going live. |
| **Backend Typecheck & Build** | **PASS** | `tsc --noEmit` (exit 0) and `tsc` (exit 0) succeeded cleanly. |
| **Frontend Lint & Build** | **PASS** | `eslint .` (exit 0) and `tsc -b && vite build` (exit 0). Main entry bundle code-split to `99.85 kB` (`30.42 kB` gzipped). |
| **Node Automated Suites (`tests/`)** | **130 / 130 PASSED (100%)** | 30/30 Unit, 30/30 Validation & Security, 30/30 Functional E2E, 28/28 UI/UX & Bundle, 12/12 Deployment Readiness. |
| **Selenium Web E2E (`selenium-e2e/`)** | **21 / 21 PASSED (100%)** | Executed in headless Chrome (`http://localhost:5173`). Report: [CivicFlow_Selenium_E2E_Latest.xlsx](selenium-e2e/reports/CivicFlow_Selenium_E2E_Latest.xlsx). |
| **Baseline Load Test (`load-testing/`)** | **134,022 reqs / 0% errors** | **100 VUs × 60.07s**: **2,231.02 req/sec**, Avg **44.73 ms**, Min **0.23 ms**, P95 **70.85 ms**, P99 **85.97 ms**, Max **145.98 ms**. Report: [CivicFlow_Load_Test_Latest.xlsx](load-testing/reports/CivicFlow_Load_Test_Latest.xlsx). |

### Test Summary by Suite

| Category | Test File | Total | Passed | Failed | Focus |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Unit Testing** | [unit.test.mjs](tests/unit.test.mjs) | 30 | 30 | 0 | Service catalog integrity, `recommendServices()` scoring/boundaries, configs |
| **Validation & Security** | [validation.test.mjs](tests/validation.test.mjs) | 30 | 30 | 0 | Zod validation, JWT/RBAC, IDOR protection, upload limits, CORS |
| **Functional Testing (E2E API)** | [functional.test.mjs](tests/functional.test.mjs) | 30 | 30 | 0 | Auth, citizen/admin flows, eligibility, checklists, apps, OCR, chat, complaints |
| **UI/UX, A11y & Bundle** | [ui-ux.test.mjs](tests/ui-ux.test.mjs) | 28 | 28 | 0 | HTML/CSS responsiveness, routes, auth interceptor, a11y, ErrorBoundary, code-splitting |
| **Deployable Readiness** | [deploy.test.mjs](tests/deploy.test.mjs) | 12 | 12 | 0 | Build artifacts, `.env`, prod secret enforcement, Postgres schema, OCR, Capacitor |
| **Selenium Web E2E (Chrome)** | [run-selenium-e2e.mjs](selenium-e2e/src/run-selenium-e2e.mjs) | 21 | 21 | 0 | Live headless Chrome end-to-end flows + [Excel Report](selenium-e2e/reports/CivicFlow_Selenium_E2E_Latest.xlsx) |
| **Baseline Load Test (100 VUs)** | [run-load-test.mjs](load-testing/src/run-load-test.mjs) | 134,022 reqs | 134,022 | 0 | 100 concurrent VUs × 60.07s (`2,231.02 RPS`, `44.73 ms` avg) + [Excel Report](load-testing/reports/CivicFlow_Load_Test_Latest.xlsx) |
| **Appium Mobile E2E (Android)** | [run-appium-e2e.mjs](appium-mobile-e2e/src/run-appium-e2e.mjs) | 12 | — | — | Capacitor `com.civicflow.ai` native + WebView E2E (syntax verified; awaits emulator/device) |

---

## 2. Defects Resolved During Testing

All 25 initial failures across the Node suite and 6 initial failures across Selenium were resolved and re-verified to **100% pass**:
- **Security & Validation ([backend/src/server.ts](backend/src/server.ts))**: Enforced ownership check on `GET /api/applications/:id` (IDOR fixed); added Zod schemas for `/api/eligibility`, `/api/recommendations`, `/api/checklist`, `/api/applications`, `/api/applications/:id/documents/:documentId`, and `/api/complaints`; required file presence on `/api/ocr/verify`; handled `MulterError` (`413`/`400`); required `JWT_SECRET` in `NODE_ENV=production`; added `civic_complaints` Postgres table; lazy-loaded `tesseract.js` OCR.
- **Environment & Mobile Config**: Added local [backend/.env](backend/.env) (gitignored) and removed hardcoded private LAN IP from [frontend/.env.android](frontend/.env.android).
- **Frontend UI/UX & Performance ([frontend/index.html](frontend/index.html), [frontend/src/App.tsx](frontend/src/App.tsx), [frontend/vite.config.ts](frontend/vite.config.ts))**: Branded `<title>CivicFlow AI</title>`, synchronous Axios request interceptor fixing reload `401` races, `/admin` `AdminPage`, wildcard `*` `NotFoundPage`, mobile drawer auth buttons, unified `TrackingPage` complaint form, `try/finally` in `Dashboard.uploadAction`, `aria-label` attributes, `SceneErrorBoundary`, `minLength={6}` on password, consistent `18` workflow count, and Vite manual chunking (`index-*.js` reduced to `99.85 kB`).

---

## 3. Complete Catalog of Executed Test Cases

### A. Unit Tests (`TC-UNIT-001` – `TC-UNIT-030`) — 30/30 PASS

| ID | Module | Test Case Description | Expected Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| `TC-UNIT-001` | `data.ts` | Verify `services` catalog length | Exactly 18 public services exported | **PASS** |
| `TC-UNIT-002` | `data.ts` | Verify all service `id` values | 18 unique non-empty strings | **PASS** |
| `TC-UNIT-003` | `data.ts` | Verify all service `title` values | 18 unique non-empty strings | **PASS** |
| `TC-UNIT-004` | `data.ts` | Verify required metadata (`department`, `category`, `duration`, `fee`, `description`) | All non-empty strings on every service | **PASS** |
| `TC-UNIT-005` | `data.ts` | Verify `popularity` range | Numeric 0–100 on all 18 services | **PASS** |
| `TC-UNIT-006` | `data.ts` | Verify `documents` array per service | Non-empty string arrays with >= 3 items each | **PASS** |
| `TC-UNIT-007` | `data.ts` | Verify civic category coverage | All 9 domains present | **PASS** |
| `TC-UNIT-008` | `data.ts` | Verify `languages` list | 7 unique languages (`English`..`Kannada`) | **PASS** |
| `TC-UNIT-009` | `recommendServices` | Verify output count | Always returns top 4 recommendations | **PASS** |
| `TC-UNIT-010` | `recommendServices` | Verify descending score sort order | `recs[i-1].score >= recs[i].score` | **PASS** |
| `TC-UNIT-011` | `recommendServices` | Verify score ceiling clamping | No score exceeds 100 | **PASS** |
| `TC-UNIT-012` | `recommendServices` | Empty profile `{}` ranking | Ranks top 4 by base popularity | **PASS** |
| `TC-UNIT-013` | `recommendServices` | Senior boundary `age: 60` | Applies +35 boost; `senior-pension` scores 100 | **PASS** |
| `TC-UNIT-014` | `recommendServices` | Pre-senior boundary `age: 59` | No +35 boost applied to `senior-pension` | **PASS** |
| `TC-UNIT-015` | `recommendServices` | Low-income boundary `income: 299999` | Applies +24 boost to eligible services | **PASS** |
| `TC-UNIT-016` | `recommendServices` | Income threshold `income: 300000` | Does not apply +24 low-income boost | **PASS** |
| `TC-UNIT-017` | `recommendServices` | Zero income `income: 0` | Does not apply +24 low-income boost | **PASS** |
| `TC-UNIT-018` | `recommendServices` | Negative income `income: -10000` | Does not apply +24 low-income boost | **PASS** |
| `TC-UNIT-019` | `recommendServices` | Property owner `ownsProperty: true` | Boosts `property-tax` and `water-connection` | **PASS** |
| `TC-UNIT-020` | `recommendServices` | Non-owner `ownsProperty: false` | Does not boost property services | **PASS** |
| `TC-UNIT-021` | `recommendServices` | Adult boundary `age: 18` | Applies +12 boost to `pan-card-services` & `voter-id-services` | **PASS** |
| `TC-UNIT-022` | `recommendServices` | Minor boundary `age: 17` | Does not apply +12 adult boost | **PASS** |
| `TC-UNIT-023` | `recommendServices` | Non-numeric string inputs | Falls back safely without `NaN` scores | **PASS** |
| `TC-UNIT-024` | `recommendServices` | Output shape preservation | Preserves all `Service` fields plus `score` | **PASS** |
| `TC-UNIT-025` | Root Config | Root `package.json` scripts | Declares `dev:backend`, `dev:frontend`, `build`, `lint` | **PASS** |
| `TC-UNIT-026` | Backend Config | `backend/package.json` dependencies & module type | `commonjs` with core runtime dependencies | **PASS** |
| `TC-UNIT-027` | Frontend Config | `frontend/package.json` dependencies & module type | `module` with React, Router, Three.js, Axios | **PASS** |
| `TC-UNIT-028` | TS Config | `backend/tsconfig.json` strictness | `strict: true` enabled | **PASS** |
| `TC-UNIT-029` | TS Config | `frontend/tsconfig.app.json` linting | `noUnusedLocals: true` and `noUnusedParameters: true` | **PASS** |
| `TC-UNIT-030` | Mobile Config | `capacitor.config.ts` structure | `appId: "com.civicflow.ai"`, `webDir: "dist"` | **PASS** |

---

### B. Validation & Security Tests (`TC-VAL-001` – `TC-VAL-030`) — 30/30 PASS

| ID | Endpoint / Area | Test Case Description | Expected Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| `TC-VAL-001` | `POST /api/auth/register` | Missing `name` | HTTP `400` (`Invalid request`) | **PASS** |
| `TC-VAL-002` | `POST /api/auth/register` | Single-char `name: "A"` | HTTP `400` | **PASS** |
| `TC-VAL-003` | `POST /api/auth/register` | Invalid `email: "not-an-email"` | HTTP `400` | **PASS** |
| `TC-VAL-004` | `POST /api/auth/register` | Password `< 6` chars | HTTP `400` | **PASS** |
| `TC-VAL-005` | `POST /api/auth/register` | Empty JSON `{}` | HTTP `400` | **PASS** |
| `TC-VAL-006` | `POST /api/auth/register` | Duplicate email | HTTP `409` (`Email already registered`) | **PASS** |
| `TC-VAL-007` | `POST /api/auth/register` | Case-insensitive duplicate email | HTTP `409` | **PASS** |
| `TC-VAL-008` | `POST /api/auth/login` | Invalid email format | HTTP `400` | **PASS** |
| `TC-VAL-009` | `POST /api/auth/login` | Empty password `""` | HTTP `400` | **PASS** |
| `TC-VAL-010` | `POST /api/auth/login` | Wrong password | HTTP `401` | **PASS** |
| `TC-VAL-011` | `POST /api/auth/login` | Unknown email | HTTP `401` | **PASS** |
| `TC-VAL-012` | `GET /api/me` | Missing `Authorization` header | HTTP `401` (`Missing token`) | **PASS** |
| `TC-VAL-013` | `GET /api/me` | Malformed Bearer token | HTTP `401` (`Invalid token`) | **PASS** |
| `TC-VAL-014` | `GET /api/me` | JWT signed with wrong secret | HTTP `401` | **PASS** |
| `TC-VAL-015` | `POST /api/applications` | Unauthenticated request | HTTP `401` | **PASS** |
| `TC-VAL-016` | `GET /api/dashboard` | Unauthenticated request | HTTP `401` | **PASS** |
| `TC-VAL-017` | `GET /api/admin/overview` | Citizen token accessing admin route | HTTP `403` (`Admin only`) | **PASS** |
| `TC-VAL-018` | `GET /api/services/:id` | Unknown service ID | HTTP `404` | **PASS** |
| `TC-VAL-019` | `POST /api/applications` | Unknown `serviceId` | HTTP `404` | **PASS** |
| `TC-VAL-020` | `GET /api/applications/:id` | Nonexistent `CFA-000000` | HTTP `404` | **PASS** |
| `TC-VAL-021` | `PATCH .../documents/:docId` | Cross-user document update | HTTP `404` | **PASS** |
| `TC-VAL-022` | `GET /api/applications/:id` | Cross-user application read (IDOR) | HTTP `404` (blocked) | **PASS** |
| `TC-VAL-023` | `POST /api/eligibility` | Request with omitted body | HTTP `< 500` (no crash) | **PASS** |
| `TC-VAL-024` | `POST /api/eligibility` | Negative `age: -10`, `income: -50000` | HTTP `400` | **PASS** |
| `TC-VAL-025` | `POST /api/checklist` | Unknown `serviceId` | HTTP `404` | **PASS** |
| `TC-VAL-026` | `PATCH .../documents/:docId` | Invalid status `"invalid_status_xyz"` | HTTP `400` | **PASS** |
| `TC-VAL-027` | `POST /api/ocr/verify` | Request with no file attached | HTTP `400` | **PASS** |
| `TC-VAL-028` | `POST /api/complaints` | Empty `subject` and `department` | HTTP `400` | **PASS** |
| `TC-VAL-029` | `POST /api/ocr/verify` | Oversized file upload (`>8 MB`) | HTTP `413` | **PASS** |
| `TC-VAL-030` | CORS Middleware | Origin `localhost:5173` vs `evil.example.com` | Allow `localhost:5173`, deny unknown | **PASS** |

---

### C. Functional Tests — End-to-End API Journeys (`TC-FUNC-001` – `TC-FUNC-030`) — 30/30 PASS

| ID | Endpoint / Flow | Test Case Description | Expected Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| `TC-FUNC-001` | `GET /api/health` | Health check in local fallback mode | `{ ok: true, db: false, ai: false }` | **PASS** |
| `TC-FUNC-002` | `GET /api/meta` | Metadata endpoint | 7 languages, 23 feature labels | **PASS** |
| `TC-FUNC-003` | `GET /api/services` | List all services | Returns 18 services | **PASS** |
| `TC-FUNC-004` | `GET /api/services/:id` | Single service lookup (`income-certificate`) | Returns exact service metadata | **PASS** |
| `TC-FUNC-005` | `POST /api/auth/register` | Register new citizen | Token + citizen user without `passwordHash` | **PASS** |
| `TC-FUNC-006` | `GET /api/me` | Fetch active user profile | Matches registered email & name | **PASS** |
| `TC-FUNC-007` | `POST /api/auth/login` | Citizen sign-in | Returns valid JWT & user | **PASS** |
| `TC-FUNC-008` | `POST /api/auth/login` | Seeded admin login (`admin@civicflow.ai`) | Returns JWT with `role: "admin"` | **PASS** |
| `TC-FUNC-009` | `GET /api/admin/overview` | Admin queue & metrics overview | Returns metrics + 18 department queues | **PASS** |
| `TC-FUNC-010` | `POST /api/eligibility` | Senior low-income profile (`age: 66, income: 120000`) | Score `82`, `senior-pension` marked `eligible: true` | **PASS** |
| `TC-FUNC-011` | `POST /api/eligibility` | Non-senior profile (`age: 45, income: 100000`) | `senior-pension` ineligible with `60+` reason if shown | **PASS** |
| `TC-FUNC-012` | `POST /api/recommendations` | Authenticated AI recommendations | 4 ranked items with 3 `matchReasons` + summary | **PASS** |
| `TC-FUNC-013` | `POST /api/checklist` | Checklist for `scholarship-application` | 6 docs, 3 tips, `estimatedReadiness: 46` | **PASS** |
| `TC-FUNC-014` | `POST /api/checklist` | Aadhaar-specific validation rule | Includes `"last 4 digits"` instruction | **PASS** |
| `TC-FUNC-015` | `POST /api/applications` | Create application | `CFA-` ID, `"Document pre-check"`, progress `42`, 5-step timeline, AI draft | **PASS** |
| `TC-FUNC-016` | `POST /api/applications` | Initial document statuses | First 2 docs `"verified"`, remaining `"missing"` | **PASS** |
| `TC-FUNC-017` | `GET /api/applications` | User isolation in list endpoint | User 2 sees 0 apps; User 1 sees 1 app | **PASS** |
| `TC-FUNC-018` | `GET /api/applications/:id` | Owner fetches created application | Returns matching `CFA-` record | **PASS** |
| `TC-FUNC-019` | `GET /api/dashboard` | Dashboard metrics & next actions | `openApplications: 1`, `verified: 2`, `missing: 2`, 2 `nextActions` | **PASS** |
| `TC-FUNC-020` | `PATCH .../documents/:docId` | Verify 3rd document | Progress recalculates to `69` | **PASS** |
| `TC-FUNC-021` | `PATCH .../documents/:docId` | Verify final missing document | Progress `80`, status transitions to `"Officer review"` | **PASS** |
| `TC-FUNC-022` | `GET /api/dashboard` | Dashboard after 100% document verification | `verified: 4`, `missing: 0`, `nextActions: []` | **PASS** |
| `TC-FUNC-023` | `POST /api/ocr/verify` | Multipart document upload | Returns `fileName`, `confidence`, 4 checks, extracted user name | **PASS** |
| `TC-FUNC-024` | `POST /api/delay-prediction` | Low-load delay risk | `"Low delay risk"` + 3 drivers | **PASS** |
| `TC-FUNC-025` | `POST /api/delay-prediction` | High-load delay risk | `"High delay risk"` (`risk > 65`) | **PASS** |
| `TC-FUNC-026` | `POST /api/chat` | Citizen chatbot query | Mentions `Income Certificate`, 2 suggested services, 4 quick actions | **PASS** |
| `TC-FUNC-027` | `POST /api/assistant/application-plan` | Application plan builder | 4 steps, 2 blockers, `readinessScore: 68` | **PASS** |
| `TC-FUNC-028` | `POST /api/translate` | Multilingual translation (`Marathi`) | Returns `[Marathi]` prefixed fallback translation | **PASS** |
| `TC-FUNC-029` | `POST /api/complaints/draft` | Complaint draft with linked `applicationId` | Draft text, 3-step `escalationPath`, `suggestedPriority: "High"` | **PASS** |
| `TC-FUNC-030` | `POST /api/complaints` & `GET /api/notifications` | Complaint submission & notifications | `CMP-` record `"Acknowledged"` + 2 notifications returned | **PASS** |

---

### D. UI/UX, Accessibility, Responsive & Bundle Tests (`TC-UIUX-001` – `TC-UIUX-028`) — 28/28 PASS

| ID | Area | Test Case Description | Expected Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| `TC-UIUX-001` | HTML Meta | UTF-8 charset & responsive viewport meta | Present in `index.html` | **PASS** |
| `TC-UIUX-002` | Branding | Branded `<title>` in `index.html` | `"CivicFlow AI"` | **PASS** |
| `TC-UIUX-003` | Mount | `#root` mount node | Present in `index.html` | **PASS** |
| `TC-UIUX-004` | Responsive | Horizontal overflow protection | `overflow-x: hidden` on `html` and `body` | **PASS** |
| `TC-UIUX-005` | Responsive | Narrow mobile support | `min-width: 320px` on `body` | **PASS** |
| `TC-UIUX-006` | Responsive | Mobile `@media (max-width: 640px)` rules | Full-width CTAs + `clamp()` fluid headings | **PASS** |
| `TC-UIUX-007` | Touch UX | Touch optimization rules | `touch-action: manipulation` & tap highlight off | **PASS** |
| `TC-UIUX-008` | Text Wrap | `.mobile-safe-text` wrapping | `overflow-wrap: anywhere` defined | **PASS** |
| `TC-UIUX-009` | Routing | Core 8 application routes | All 8 core routes present | **PASS** |
| `TC-UIUX-010` | Routing | Wildcard `*` 404 fallback route | Renders `NotFoundPage` | **PASS** |
| `TC-UIUX-011` | Routing | `/admin` route matching AuthPage copy | `AdminPage` at `/admin` | **PASS** |
| `TC-UIUX-012` | Auth Guard | Protected citizen routes | Wrapped in `<Protected auth={auth}>` | **PASS** |
| `TC-UIUX-013` | Navigation | Desktop header links | All 7 primary nav links present | **PASS** |
| `TC-UIUX-014` | Mobile Nav | Mobile drawer Sign in / Logout parity | Auth CTA inside mobile dropdown | **PASS** |
| `TC-UIUX-015` | Auth State | Sync `Authorization` header injection | Axios request interceptor attaches token before child effects | **PASS** |
| `TC-UIUX-016` | Accessibility | `aria-label` on icon-only buttons | Menu, Mic, Send buttons labeled | **PASS** |
| `TC-UIUX-017` | Resilience | Three.js `<Canvas>` ErrorBoundary | `SceneErrorBoundary` wraps `<Canvas>` | **PASS** |
| `TC-UIUX-018` | Copy | Hero vs `impactStats` workflow count | Consistent `18` workflows | **PASS** |
| `TC-UIUX-019` | Form UX | `AuthPage` password `minLength={6}` | `minLength={6}` enforced | **PASS** |
| `TC-UIUX-020` | Directory UX | Live search & category filtering | Filters across title, dept, category | **PASS** |
| `TC-UIUX-021` | Documents UX | Checklist selector & OCR pass/fix badges | Implemented cleanly | **PASS** |
| `TC-UIUX-022` | Assistant UX | Web Speech voice fallback + 3 translation langs | Graceful unsupported-browser message | **PASS** |
| `TC-UIUX-023` | Tracking UX | Unified complaint draft & submit form | Single synced state/inputs | **PASS** |
| `TC-UIUX-024` | Error UX | `Dashboard.uploadAction` `try/finally` | Always resets `uploading` state | **PASS** |
| `TC-UIUX-025` | Build Assets | `dist/index.html` asset references | Valid existing JS & CSS files | **PASS** |
| `TC-UIUX-026` | Build CSS | Custom theme classes in built CSS | `.glass`, `.panel`, `.neon-button` compiled | **PASS** |
| `TC-UIUX-027` | Performance | Main JS entry bundle `<= 500 kB` | `index-*.js` is `99.85 kB` | **PASS** |
| `TC-UIUX-028` | Mobile Build | Capacitor `webDir` & `androidScheme` alignment | Matches `dist` & `https://localhost` CORS | **PASS** |

---

### E. Deployment Readiness Tests (`TC-DEP-001` – `TC-DEP-012`) — 12/12 PASS

| ID | Area | Test Case Description | Expected Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| `TC-DEP-001` | Artifacts | Backend `dist/server.js` & `dist/data.js` exist | Compiled files present | **PASS** |
| `TC-DEP-002` | Artifacts | Frontend `dist/index.html` exists | Built bundle present | **PASS** |
| `TC-DEP-003` | Scripts | Root `build` & `lint` orchestration scripts | Configured in root `package.json` | **PASS** |
| `TC-DEP-004` | Env Docs | `backend/.env.example` keys | Documents all 5 environment keys | **PASS** |
| `TC-DEP-005` | Env File | `backend/.env` presence | Present (gitignored) | **PASS** |
| `TC-DEP-006` | Git Hygiene | `.gitignore` exclusions | Ignores `.env`, `node_modules`, `dist`, `uploads` | **PASS** |
| `TC-DEP-007` | Storage | `backend/uploads` directory exists | Present for `multer` | **PASS** |
| `TC-DEP-008` | Secrets | Production `JWT_SECRET` enforcement | Throws if unset when `NODE_ENV=production` | **PASS** |
| `TC-DEP-009` | Persistence | Postgres persistence for complaints | `civic_complaints` table created/used | **PASS** |
| `TC-DEP-010` | OCR Engine | `tesseract.js` OCR integration | Lazy-imports and calls `recognize` | **PASS** |
| `TC-DEP-011` | Mobile Env | `frontend/.env.android` API URL | Uses `http://localhost:4500/api` (no private LAN IP) | **PASS** |
| `TC-DEP-012` | Boot Check | Live server boot & `/api/health` | Responds `200 { ok: true }` < 5s | **PASS** |

---

### F. Selenium WebDriver E2E Tests (`SEL-E2E-001` – `SEL-E2E-021`) — 21/21 PASS (100%)

Excel workbook: [CivicFlow_Selenium_E2E_Latest.xlsx](selenium-e2e/reports/CivicFlow_Selenium_E2E_Latest.xlsx)

| ID | Module | Test Case Description | Expected Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| `SEL-E2E-001` | Landing Page | Hero headline, CTAs, workflow steps, service pills | All landing sections render | **PASS** |
| `SEL-E2E-002` | Landing Page | Branded `<title>` in browser tab | Contains `CivicFlow` | **PASS** |
| `SEL-E2E-003` | Landing Page | Three.js 3D hero `<canvas>` | Non-zero canvas box renders | **PASS** |
| `SEL-E2E-004` | Mobile Responsive | `390x844` layout + hamburger drawer | No horizontal overflow; drawer opens | **PASS** |
| `SEL-E2E-005` | Mobile Responsive | Mobile drawer auth button parity | Shows `Sign in` or `Logout` | **PASS** |
| `SEL-E2E-006` | Routing & Guard | Unauthenticated `/dashboard` redirect | Redirects to `/auth` | **PASS** |
| `SEL-E2E-007` | Routing & Guard | Unknown route handling | Renders 404 fallback | **PASS** |
| `SEL-E2E-008` | Authentication | Register new citizen & redirect | Lands on `/dashboard` | **PASS** |
| `SEL-E2E-009` | Dashboard | KPI cards, Next actions & Notifications | All 4 KPIs + notifications render | **PASS** |
| `SEL-E2E-010` | Dashboard | Refresh `/dashboard` preserves auth fetch | Notifications reload cleanly | **PASS** |
| `SEL-E2E-011` | Eligibility | Submit profile (`age: 65, income: 120000`) | `% profile fit` + `Senior Citizen Pension` | **PASS** |
| `SEL-E2E-012` | Service Directory | Load 18 services, filter `Certificates` + `"Income"` | Filters to `Income Certificate` | **PASS** |
| `SEL-E2E-013` | Service Directory | Generate checklist & create application | Checklist + `Application CFA-... created` | **PASS** |
| `SEL-E2E-014` | Document Assistant | Checklist + real PNG upload OCR verification | Confidence `%` + 4 Pass/Fix checks | **PASS** |
| `SEL-E2E-015` | AI Assistant | Application plan builder + Hindi translation | Readiness `%` + `[Hindi]` translation | **PASS** |
| `SEL-E2E-016` | AI Assistant | Chatbot, Delay Risk Model, Complaint Draft | All 3 widgets render outputs | **PASS** |
| `SEL-E2E-017` | Tracking | Verify missing docs to `Officer review` | Status transitions to `Officer review` | **PASS** |
| `SEL-E2E-018` | Tracking | Generate complaint draft & submit complaint | `Complaint CMP-... acknowledged` | **PASS** |
| `SEL-E2E-019` | Tracking | Unified Complaint assistant & Submit form | Synced single complaint form state | **PASS** |
| `SEL-E2E-020` | Auth & Admin | Logout + Admin demo (`admin@civicflow.ai`) login | Logs out & loads `Welcome, Civic Admin` | **PASS** |
| `SEL-E2E-021` | Auth & Admin | Advertised `/admin` panel route | Renders Admin overview dashboard | **PASS** |

---

### G. Appium Mobile E2E Tests (`MOB-E2E-001` – `MOB-E2E-012`) — Separate Folder (`appium-mobile-e2e/`)

Defined in [run-appium-e2e.mjs](appium-mobile-e2e/src/run-appium-e2e.mjs) using [caps.android.mjs](appium-mobile-e2e/config/caps.android.mjs). Syntax verified (`node --check`); ready to execute once an Android emulator/device (`adb devices`) and debug APK (`npm --prefix frontend run android:build`) are attached.

---

## 4. How to Re-Run Locally

```powershell
# 1. Build & lint
npm run lint
npm run build

# 2. All 130 Unit, Validation, Functional, UI/UX, and Deploy tests
node --test tests/unit.test.mjs tests/validation.test.mjs tests/functional.test.mjs tests/ui-ux.test.mjs tests/deploy.test.mjs

# 3. Selenium Web E2E + Excel Report
cd selenium-e2e; npm run test:e2e

# 4. Baseline Load Test (100 VUs x 60s) + Excel Report
cd ..\load-testing; npm run test:load
```
