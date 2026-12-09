# CivicFlow AI (`CIVICFLOW-main`) — QA Test Report & Deployable Status

## 1. Executive Summary & Deployable Status

| Dimension | Status | Details |
| :--- | :--- | :--- |
| **Overall Deployable Verdict** | **CONDITIONAL (Demo / Staging Only — NOT Production Ready)** | Builds, lint, typecheck, and all 60 core unit & functional API journeys pass, **but 25 tests failed** revealing 1 P0 security vulnerability (IDOR), missing API input validation, missing frontend Admin UI, auth reload race condition, stubbed OCR, and missing `.env`/secrets hardening. |
| **Backend Typecheck & Build** | **PASS** | `tsc --noEmit` (exit 0) and `tsc` (exit 0) succeeded cleanly. |
| **Frontend Lint & Build** | **PASS (with bundle warning)** | `eslint .` (exit 0) and `tsc -b && vite build` (exit 0) succeeded in 21.52s. Vite warned that `dist/assets/index-u2KWijd0.js` is `1,464.18 kB` (`424.08 kB` gzipped), exceeding the 500 kB chunk budget. |
| **Automated Test Execution** | **105 / 130 PASSED (80.8%)** | 30/30 Unit, 30/30 Functional E2E, 22/30 Validation & Security, 16/28 UI/UX & Bundle, 7/12 Deployment Readiness. |
| **Runtime Mode Tested** | **In-Memory + Local AI Fallback** | `backend/.env` is absent; `GET /api/health` returned `{ ok: true, db: false, ai: false }`. |

### Test Summary by Category

| Category | Test File | Total | Passed | Failed | Focus |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Unit Testing** | [unit.test.mjs](tests/unit.test.mjs) | 30 | 30 | 0 | Service catalog integrity, `recommendServices()` scoring/boundaries, configs |
| **Validation & Security** | [validation.test.mjs](tests/validation.test.mjs) | 30 | 22 | 8 | Zod validation, JWT/RBAC, IDOR, upload limits, CORS, missing-body crashes |
| **Functional Testing (E2E API)** | [functional.test.mjs](tests/functional.test.mjs) | 30 | 30 | 0 | Auth, citizen/admin flows, eligibility, checklists, apps, OCR, chat, complaints |
| **UI/UX, A11y & Bundle** | [ui-ux.test.mjs](tests/ui-ux.test.mjs) | 28 | 16 | 12 | HTML/CSS responsiveness, routes, auth sync, a11y, ErrorBoundary, Vite bundle |
| **Deployable Readiness** | [deploy.test.mjs](tests/deploy.test.mjs) | 12 | 7 | 5 | Build artifacts, `.env`, secrets safety, Postgres persistence, Capacitor config |
| **TOTAL** | **5 Suites** | **130** | **105** | **25** | **130 Unique Automated Test Cases** |

---

## 2. Deployable Status & Prioritized Blockers

### P0 Security & Data Integrity Blockers (Must Fix Before Production)
1. **IDOR Vulnerability (`TC-VAL-022`)**: `GET /api/applications/:id` in [backend/src/server.ts](backend/src/server.ts#L279-L283) does not verify `record.userId === req.user.id` (nor query Postgres on restart). Any logged-in citizen can read another citizen's application and personal draft by ID.
2. **Hardcoded JWT Secret Fallback (`TC-DEP-008`)**: [backend/src/server.ts](backend/src/server.ts#L33) falls back to `"dev-civicflow-secret"` if `JWT_SECRET` is unset, allowing token forgery in misconfigured deployments.
3. **Missing `.env` (`TC-DEP-005`) & Volatile Complaints (`TC-DEP-009`)**: No `backend/.env` is configured, and `complaints` are stored only in an in-memory `Map` (lost on restart even when `DATABASE_URL` is provided).

### P1 Functional, Validation & UX Blockers
- **Empty-Body 500 Crash (`TC-VAL-023`)**: `POST /api/eligibility` crashes with HTTP `500` if `req.body` is undefined.
- **Unvalidated API Inputs (`TC-VAL-024`–`029`)**: Negative age/income (`-10`, `-50000`), unknown `serviceId` silent fallback on `/api/checklist`, arbitrary document status strings (`"invalid_status_xyz"`), missing file on `/api/ocr/verify`, empty complaint fields, and `>8 MB` uploads returning HTTP `500` (`MulterError`) instead of `400`/`413`.
- **Auth Header Reload Race (`TC-UIUX-015`)**: `useAuth()` in [frontend/src/App.tsx](frontend/src/App.tsx#L105-L129) sets `api.defaults.headers.common.Authorization` inside a parent `useEffect`, which runs *after* child `Dashboard`/`TrackingPage` `useEffect` requests on page refresh — causing `401` errors on reload.
- **Missing Admin UI (`TC-UIUX-011`)**: `AuthPage` advertises `"Role-based admin panel"` and `admin@civicflow.ai`, but `/admin` does not exist in `<Routes>`.
- **Mobile Nav & Tracking UX Gaps (`TC-UIUX-014`, `TC-UIUX-023`, `TC-UIUX-024`)**: Mobile hamburger drawer omits Sign in / Logout buttons; `TrackingPage` has two disconnected complaint forms; `Dashboard.uploadAction` lacks `try/finally` so the uploading label locks if OCR/PATCH fails.
- **Stubbed OCR (`TC-DEP-010`)**: `tesseract.js` is installed in `backend/package.json` but never imported; `/api/ocr/verify` returns `Math.floor(82 + Math.random() * 14)`.
- **Android Build Config (`TC-DEP-011`)**: [frontend/.env.android](frontend/.env.android) hardcodes private LAN IP `http://10.68.182.173:4500/api`.

### P2 Polish, Accessibility & Performance Items
- [frontend/index.html](frontend/index.html#L7) still has `<title>frontend</title>` (`TC-UIUX-002`).
- No wildcard `*` 404 route (`TC-UIUX-010`).
- Icon-only buttons (menu, mic, send) lack `aria-label` (`TC-UIUX-016`).
- Three.js `<Scene />` lacks an `ErrorBoundary` for WebGL-disabled browsers (`TC-UIUX-017`).
- Copy mismatch on HomePage: `"18 service journeys"` vs `"20+ service workflows"` (`TC-UIUX-018`).
- `AuthPage` password input lacks `minLength={6}` (`TC-UIUX-019`).
- Production JS bundle is `1,429.9 kB` (`1,464.18 kB` Vite output) — exceeds 500 kB recommendation (`TC-UIUX-027`).

---

## 3. Complete Catalog of All 130 Unique Test Cases

### A. Unit Tests (`TC-UNIT-001` – `TC-UNIT-030`) — 30/30 PASS

| ID | Module | Test Case Description | Expected Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| `TC-UNIT-001` | `data.ts` | Verify `services` catalog length | Exactly 18 public services exported | **PASS** |
| `TC-UNIT-002` | `data.ts` | Verify all service `id` values | 18 unique non-empty strings | **PASS** |
| `TC-UNIT-003` | `data.ts` | Verify all service `title` values | 18 unique non-empty strings | **PASS** |
| `TC-UNIT-004` | `data.ts` | Verify required metadata (`department`, `category`, `duration`, `fee`, `description`) | All non-empty strings on every service | **PASS** |
| `TC-UNIT-005` | `data.ts` | Verify `popularity` range | Numeric 0–100 on all 18 services | **PASS** |
| `TC-UNIT-006` | `data.ts` | Verify `documents` array per service | Non-empty string arrays with >= 3 items each | **PASS** |
| `TC-UNIT-007` | `data.ts` | Verify civic category coverage | All 9 domains present (`Certificates`, `Benefits`, `Identity`, etc.) | **PASS** |
| `TC-UNIT-008` | `data.ts` | Verify `languages` list | 7 unique languages (`English`..`Kannada`) | **PASS** |
| `TC-UNIT-009` | `recommendServices` | Verify output count | Always returns top 4 recommendations | **PASS** |
| `TC-UNIT-010` | `recommendServices` | Verify descending score sort order | `recs[i-1].score >= recs[i].score` | **PASS** |
| `TC-UNIT-011` | `recommendServices` | Verify score ceiling clamping | No score exceeds 100 | **PASS** |
| `TC-UNIT-012` | `recommendServices` | Empty profile `{}` ranking | Ranks top 4 by base popularity | **PASS** |
| `TC-UNIT-013` | `recommendServices` | Senior boundary `age: 60` | Applies +35 boost; `senior-pension` scores 100 in top 4 | **PASS** |
| `TC-UNIT-014` | `recommendServices` | Pre-senior boundary `age: 59` | No +35 boost applied to `senior-pension` | **PASS** |
| `TC-UNIT-015` | `recommendServices` | Low-income boundary `income: 299999` | Applies +24 boost to eligible welfare/cert services | **PASS** |
| `TC-UNIT-016` | `recommendServices` | Income threshold `income: 300000` | Does not apply +24 low-income boost | **PASS** |
| `TC-UNIT-017` | `recommendServices` | Zero income `income: 0` | Does not apply +24 low-income boost | **PASS** |
| `TC-UNIT-018` | `recommendServices` | Negative income `income: -10000` | Does not apply +24 low-income boost | **PASS** |
| `TC-UNIT-019` | `recommendServices` | Property owner `ownsProperty: true` | Boosts `property-tax` and `water-connection` into top 4 | **PASS** |
| `TC-UNIT-020` | `recommendServices` | Non-owner `ownsProperty: false` | Does not boost property services | **PASS** |
| `TC-UNIT-021` | `recommendServices` | Adult boundary `age: 18` | Applies +12 boost to `pan-card-services` and `voter-id-services` | **PASS** |
| `TC-UNIT-022` | `recommendServices` | Minor boundary `age: 17` | Does not apply +12 adult boost | **PASS** |
| `TC-UNIT-023` | `recommendServices` | Non-numeric string inputs (`"invalid"`, `"abc"`) | Falls back safely without `NaN` scores | **PASS** |
| `TC-UNIT-024` | `recommendServices` | Output shape preservation | Preserves all `Service` fields plus `score` | **PASS** |
| `TC-UNIT-025` | Root Config | Root `package.json` scripts | Declares `dev:backend`, `dev:frontend`, `build`, `lint` | **PASS** |
| `TC-UNIT-026` | Backend Config | `backend/package.json` dependencies & module type | `commonjs` with `express`, `zod`, `pg`, `jsonwebtoken`, `bcryptjs`, `multer`, `openai`, `cors` | **PASS** |
| `TC-UNIT-027` | Frontend Config | `frontend/package.json` dependencies & module type | `module` with `react`, `react-router-dom`, `axios`, `three`, `framer-motion`, `lucide-react` | **PASS** |
| `TC-UNIT-028` | TS Config | `backend/tsconfig.json` strictness | `strict: true` enabled | **PASS** |
| `TC-UNIT-029` | TS Config | `frontend/tsconfig.app.json` linting | `noUnusedLocals: true` and `noUnusedParameters: true` | **PASS** |
| `TC-UNIT-030` | Mobile Config | `capacitor.config.ts` structure | `appId: "com.civicflow.ai"`, `webDir: "dist"` | **PASS** |

---

### B. Validation & Security Tests (`TC-VAL-001` – `TC-VAL-030`) — 22/30 PASS, 8 FAIL

| ID | Endpoint / Area | Test Case Description | Expected Result | Status | Defect Notes |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `TC-VAL-001` | `POST /api/auth/register` | Missing `name` | HTTP `400` (`Invalid request`) | **PASS** | — |
| `TC-VAL-002` | `POST /api/auth/register` | Single-char `name: "A"` | HTTP `400` | **PASS** | — |
| `TC-VAL-003` | `POST /api/auth/register` | Invalid `email: "not-an-email"` | HTTP `400` | **PASS** | — |
| `TC-VAL-004` | `POST /api/auth/register` | Password `< 6` chars (`"12345"`) | HTTP `400` | **PASS** | — |
| `TC-VAL-005` | `POST /api/auth/register` | Empty JSON `{}` | HTTP `400` | **PASS** | — |
| `TC-VAL-006` | `POST /api/auth/register` | Duplicate email | HTTP `409` (`Email already registered`) | **PASS** | — |
| `TC-VAL-007` | `POST /api/auth/register` | Case-insensitive duplicate email (`VAL1@...`) | HTTP `409` | **PASS** | — |
| `TC-VAL-008` | `POST /api/auth/login` | Invalid email format | HTTP `400` | **PASS** | — |
| `TC-VAL-009` | `POST /api/auth/login` | Empty password `""` | HTTP `400` | **PASS** | — |
| `TC-VAL-010` | `POST /api/auth/login` | Wrong password | HTTP `401` | **PASS** | — |
| `TC-VAL-011` | `POST /api/auth/login` | Unknown email | HTTP `401` | **PASS** | — |
| `TC-VAL-012` | `GET /api/me` | Missing `Authorization` header | HTTP `401` (`Missing token`) | **PASS** | — |
| `TC-VAL-013` | `GET /api/me` | Malformed Bearer token | HTTP `401` (`Invalid token`) | **PASS** | — |
| `TC-VAL-014` | `GET /api/me` | JWT signed with wrong secret | HTTP `401` | **PASS** | — |
| `TC-VAL-015` | `POST /api/applications` | Unauthenticated request | HTTP `401` | **PASS** | — |
| `TC-VAL-016` | `GET /api/dashboard` | Unauthenticated request | HTTP `401` | **PASS** | — |
| `TC-VAL-017` | `GET /api/admin/overview` | Citizen token accessing admin route | HTTP `403` (`Admin only`) | **PASS** | — |
| `TC-VAL-018` | `GET /api/services/:id` | Unknown service ID | HTTP `404` | **PASS** | — |
| `TC-VAL-019` | `POST /api/applications` | Unknown `serviceId` | HTTP `404` | **PASS** | — |
| `TC-VAL-020` | `GET /api/applications/:id` | Nonexistent `CFA-000000` | HTTP `404` | **PASS** | — |
| `TC-VAL-021` | `PATCH /api/applications/:id/documents/:docId` | Cross-user document update | HTTP `404` | **PASS** | — |
| `TC-VAL-022` | `GET /api/applications/:id` | Cross-user application read (IDOR) | HTTP `403` or `404` | **FAIL** | Returned `200`; missing `userId` ownership check |
| `TC-VAL-023` | `POST /api/eligibility` | Request with omitted body | HTTP `400` (not `500`) | **FAIL** | Returned `500` (`req.body` undefined crash) |
| `TC-VAL-024` | `POST /api/eligibility` | Negative `age: -10`, `income: -50000` | HTTP `400` | **FAIL** | Returned `200`; no Zod schema validation |
| `TC-VAL-025` | `POST /api/checklist` | Unknown `serviceId` | HTTP `400` or `404` | **FAIL** | Returned `200` with `income-certificate` fallback |
| `TC-VAL-026` | `PATCH .../documents/:docId` | Invalid status `"invalid_status_xyz"` | HTTP `400` | **FAIL** | Returned `200`; unvalidated status enum |
| `TC-VAL-027` | `POST /api/ocr/verify` | Request with no file attached | HTTP `400` | **FAIL** | Returned `200` verified mock response |
| `TC-VAL-028` | `POST /api/complaints` | Empty `subject` and `department` | HTTP `400` | **FAIL** | Returned `200` and saved empty complaint |
| `TC-VAL-029` | `POST /api/ocr/verify` | Oversized file upload (`>8 MB`) | HTTP `400` or `413` | **FAIL** | Returned `500` (unhandled `MulterError`) |
| `TC-VAL-030` | CORS Middleware | Origin `localhost:5173` vs `evil.example.com` | Allow `localhost:5173`, deny unknown | **PASS** | — |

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
| `TC-FUNC-023` | `POST /api/ocr/verify` | Multipart document upload | Returns `fileName`, `confidence` (82–95), 4 checks, extracted user name | **PASS** |
| `TC-FUNC-024` | `POST /api/delay-prediction` | Low-load delay risk | `"Low delay risk"` + 3 drivers | **PASS** |
| `TC-FUNC-025` | `POST /api/delay-prediction` | High-load delay risk | `"High delay risk"` (`risk > 65`) | **PASS** |
| `TC-FUNC-026` | `POST /api/chat` | Citizen chatbot query | Mentions `Income Certificate`, 2 suggested services, 4 quick actions | **PASS** |
| `TC-FUNC-027` | `POST /api/assistant/application-plan` | Application plan builder | 4 steps, 2 blockers, `readinessScore: 68` | **PASS** |
| `TC-FUNC-028` | `POST /api/translate` | Multilingual translation (`Marathi`) | Returns `[Marathi]` prefixed fallback translation | **PASS** |
| `TC-FUNC-029` | `POST /api/complaints/draft` | Complaint draft with linked `applicationId` | Draft text, 3-step `escalationPath`, `suggestedPriority: "High"` | **PASS** |
| `TC-FUNC-030` | `POST /api/complaints` & `GET /api/notifications` | Complaint submission & notifications | `CMP-` record `"Acknowledged"` + 2 notifications returned | **PASS** |

---

### D. UI/UX, Accessibility, Responsive & Bundle Tests (`TC-UIUX-001` – `TC-UIUX-028`) — 16/28 PASS, 12 FAIL

| ID | Area | Test Case Description | Expected Result | Status | Defect Notes |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `TC-UIUX-001` | HTML Meta | UTF-8 charset & responsive viewport meta | Present in `index.html` | **PASS** | — |
| `TC-UIUX-002` | Branding | Branded `<title>` in `index.html` | Branded `"CivicFlow AI"` title | **FAIL** | Still set to `"frontend"` |
| `TC-UIUX-003` | Mount | `#root` mount node | Present in `index.html` | **PASS** | — |
| `TC-UIUX-004` | Responsive | Horizontal overflow protection | `overflow-x: hidden` on `html` and `body` | **PASS** | — |
| `TC-UIUX-005` | Responsive | Narrow mobile support | `min-width: 320px` on `body` | **PASS** | — |
| `TC-UIUX-006` | Responsive | Mobile `@media (max-width: 640px)` rules | Full-width CTAs + `clamp()` fluid headings | **PASS** | — |
| `TC-UIUX-007` | Touch UX | Touch optimization rules | `touch-action: manipulation` & tap highlight off | **PASS** | — |
| `TC-UIUX-008` | Text Wrap | `.mobile-safe-text` wrapping | `overflow-wrap: anywhere` defined | **PASS** | — |
| `TC-UIUX-009` | Routing | Core 8 application routes | `/`, `/auth`, `/dashboard`, `/eligibility`, `/services`, `/documents`, `/assistant`, `/tracking` | **PASS** | — |
| `TC-UIUX-010` | Routing | Wildcard `*` 404 fallback route | Renders fallback 404 page | **FAIL** | No `*` route; unknown URLs render blank |
| `TC-UIUX-011` | Routing | `/admin` route matching AuthPage copy | `/admin` route present | **FAIL** | Advertised in `AuthPage` but unimplemented in `App.tsx` |
| `TC-UIUX-012` | Auth Guard | Protected citizen routes | Wrapped in `<Protected auth={auth}>` | **PASS** | — |
| `TC-UIUX-013` | Navigation | Desktop header links | All 7 primary nav links present | **PASS** | — |
| `TC-UIUX-014` | Mobile Nav | Mobile drawer Sign in / Logout parity | Auth CTA inside mobile dropdown | **FAIL** | Omitted in mobile menu (`{open && ...}`) |
| `TC-UIUX-015` | Auth State | Sync `Authorization` header init before child effects | Set synchronously outside `useEffect` | **FAIL** | Causes 401 race on reload of protected routes |
| `TC-UIUX-016` | Accessibility | `aria-label` on icon-only buttons | Menu, Mic, Send buttons labeled | **FAIL** | Missing `aria-label` attributes |
| `TC-UIUX-017` | Resilience | Three.js `<Canvas>` ErrorBoundary | Fallback when WebGL unavailable | **FAIL** | No `ErrorBoundary` wrapping `<Scene />` |
| `TC-UIUX-018` | Copy | Hero vs `impactStats` workflow count | Consistent service count | **FAIL** | Hero says `18`, `impactStats` says `20+` |
| `TC-UIUX-019` | Form UX | `AuthPage` password `minLength={6}` | Client-side minLength attribute | **FAIL** | Missing `minLength={6}` on password input |
| `TC-UIUX-020` | Directory UX | Live search & category filtering | Filters across title, dept, category | **PASS** | — |
| `TC-UIUX-021` | Documents UX | Checklist selector & OCR pass/fix badges | Implemented cleanly | **PASS** | — |
| `TC-UIUX-022` | Assistant UX | Web Speech voice fallback + 3 translation langs | Graceful unsupported-browser message | **PASS** | — |
| `TC-UIUX-023` | Tracking UX | Synced complaint draft & submit forms | Single unified state/inputs | **FAIL** | Two disconnected `subject`/`department` forms |
| `TC-UIUX-024` | Error UX | `Dashboard.uploadAction` `try/finally` | Resets `uploading` state on error | **FAIL** | Missing `try/catch/finally` |
| `TC-UIUX-025` | Build Assets | `dist/index.html` asset references | Valid existing JS & CSS files | **PASS** | — |
| `TC-UIUX-026` | Build CSS | Custom theme classes in built CSS | `.glass`, `.panel`, `.neon-button` compiled | **PASS** | — |
| `TC-UIUX-027` | Performance | Main JS bundle `<= 500 kB` | Chunk under 500 kB | **FAIL** | Main JS bundle is `1,429.9 kB` (`1,464.18 kB` Vite) |
| `TC-UIUX-028` | Mobile Build | Capacitor `webDir` & `androidScheme` alignment | Matches `dist` & `https://localhost` CORS | **PASS** | — |

---

### E. Deployment Readiness Tests (`TC-DEP-001` – `TC-DEP-012`) — 7/12 PASS, 5 FAIL

| ID | Area | Test Case Description | Expected Result | Status | Defect Notes |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `TC-DEP-001` | Artifacts | Backend `dist/server.js` & `dist/data.js` exist | Compiled files present | **PASS** | — |
| `TC-DEP-002` | Artifacts | Frontend `dist/index.html` exists | Built bundle present | **PASS** | — |
| `TC-DEP-003` | Scripts | Root `build` & `lint` orchestration scripts | Configured in root `package.json` | **PASS** | — |
| `TC-DEP-004` | Env Docs | `backend/.env.example` keys | Documents `PORT`, `JWT_SECRET`, `DATABASE_URL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | **PASS** | — |
| `TC-DEP-005` | Env File | `backend/.env` presence | Present for deployment | **FAIL** | Missing `.env`; runs on defaults/in-memory |
| `TC-DEP-006` | Git Hygiene | `.gitignore` exclusions | Ignores `.env`, `node_modules`, `dist`, `uploads` | **PASS** | — |
| `TC-DEP-007` | Storage | `backend/uploads` directory exists | Present for `multer` | **PASS** | — |
| `TC-DEP-008` | Secrets | Production `JWT_SECRET` enforcement | Fails fast if unset in prod | **FAIL** | Silently falls back to `"dev-civicflow-secret"` |
| `TC-DEP-009` | Persistence | Postgres persistence for complaints | `civic_complaints` table created/used | **FAIL** | Complaints stored in memory only |
| `TC-DEP-010` | OCR Engine | Real `tesseract.js` OCR execution | Invokes `tesseract.js` | **FAIL** | Dependency unused; `Math.random()` stub |
| `TC-DEP-011` | Mobile Env | `frontend/.env.android` API URL | Configurable/HTTPS endpoint | **FAIL** | Hardcoded private IP `http://10.68.182.173:4500/api` |
| `TC-DEP-012` | Boot Check | Live server boot & `/api/health` | Responds `200 { ok: true }` < 5s | **PASS** | — |

---

## 4. How to Re-Run Locally

```bash
npm run build
node --test tests/unit.test.mjs tests/validation.test.mjs tests/functional.test.mjs tests/ui-ux.test.mjs tests/deploy.test.mjs
```
