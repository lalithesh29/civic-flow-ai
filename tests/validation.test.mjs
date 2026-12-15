import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { apiRequest, BACKEND_DIR, startTestServer } from "./helpers/server-harness.mjs";

const require = createRequire(path.join(BACKEND_DIR, "package.json"));
const jwt = require("jsonwebtoken");

let srv;
let citizenToken = "";
let citizen2Token = "";
let citizen1AppId = "";
let citizen1DocId = "";

describe("Validation & Security Tests - CivicFlow API", () => {
  before(async () => {
    srv = await startTestServer();

    const r1 = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Validator One", email: "val1@civicflow.test", password: "Password@123" }
    });
    citizenToken = r1.json.token;

    const r2 = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Validator Two", email: "val2@civicflow.test", password: "Password@123" }
    });
    citizen2Token = r2.json.token;

    const appRes = await apiRequest(srv.baseUrl, "/applications", {
      method: "POST",
      token: citizenToken,
      body: { serviceId: "income-certificate", purpose: "Scholarship validation" }
    });
    citizen1AppId = appRes.json.id;
    citizen1DocId = appRes.json.documents[0].id;
  });

  after(async () => {
    if (srv) await srv.stop();
  });

  it("TC-VAL-001: register rejects missing name with 400", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { email: "noname@civicflow.test", password: "Password@123" }
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.message, "Invalid request");
  });

  it("TC-VAL-002: register rejects single-character name with 400", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "A", email: "shortname@civicflow.test", password: "Password@123" }
    });
    assert.equal(res.status, 400);
  });

  it("TC-VAL-003: register rejects malformed email with 400", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Bad Email", email: "not-an-email", password: "Password@123" }
    });
    assert.equal(res.status, 400);
  });

  it("TC-VAL-004: register rejects password shorter than 6 characters with 400", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Short Pass", email: "shortpass@civicflow.test", password: "12345" }
    });
    assert.equal(res.status, 400);
  });

  it("TC-VAL-005: register rejects empty JSON object with 400", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: {}
    });
    assert.equal(res.status, 400);
  });

  it("TC-VAL-006: register rejects duplicate email with 409", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Duplicate", email: "val1@civicflow.test", password: "Password@123" }
    });
    assert.equal(res.status, 409);
    assert.equal(res.json.message, "Email already registered");
  });

  it("TC-VAL-007: register rejects duplicate email case-insensitively with 409", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Case Dup", email: "VAL1@CIVICFLOW.TEST", password: "Password@123" }
    });
    assert.equal(res.status, 409);
  });

  it("TC-VAL-008: login rejects malformed email with 400", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/login", {
      method: "POST",
      body: { email: "bad-email", password: "Password@123" }
    });
    assert.equal(res.status, 400);
  });

  it("TC-VAL-009: login rejects empty password with 400", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/login", {
      method: "POST",
      body: { email: "val1@civicflow.test", password: "" }
    });
    assert.equal(res.status, 400);
  });

  it("TC-VAL-010: login rejects incorrect password with 401", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/login", {
      method: "POST",
      body: { email: "val1@civicflow.test", password: "WrongPassword" }
    });
    assert.equal(res.status, 401);
  });

  it("TC-VAL-011: login rejects unknown email with 401", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/login", {
      method: "POST",
      body: { email: "nobody@civicflow.test", password: "Password@123" }
    });
    assert.equal(res.status, 401);
  });

  it("TC-VAL-012: GET /api/me rejects request without Authorization header (401)", async () => {
    const res = await apiRequest(srv.baseUrl, "/me");
    assert.equal(res.status, 401);
    assert.equal(res.json.message, "Missing token");
  });

  it("TC-VAL-013: GET /api/me rejects malformed Bearer token (401)", async () => {
    const res = await apiRequest(srv.baseUrl, "/me", { token: "not.a.jwt" });
    assert.equal(res.status, 401);
    assert.equal(res.json.message, "Invalid token");
  });

  it("TC-VAL-014: GET /api/me rejects JWT signed with wrong secret (401)", async () => {
    const forged = jwt.sign({ sub: "admin-1", email: "admin@civicflow.ai" }, "wrong-secret");
    const res = await apiRequest(srv.baseUrl, "/me", { token: forged });
    assert.equal(res.status, 401);
  });

  it("TC-VAL-015: POST /api/applications requires authentication (401)", async () => {
    const res = await apiRequest(srv.baseUrl, "/applications", {
      method: "POST",
      body: { serviceId: "income-certificate" }
    });
    assert.equal(res.status, 401);
  });

  it("TC-VAL-016: GET /api/dashboard requires authentication (401)", async () => {
    const res = await apiRequest(srv.baseUrl, "/dashboard");
    assert.equal(res.status, 401);
  });

  it("TC-VAL-017: GET /api/admin/overview forbids citizen role with 403", async () => {
    const res = await apiRequest(srv.baseUrl, "/admin/overview", { token: citizenToken });
    assert.equal(res.status, 403);
    assert.equal(res.json.message, "Admin only");
  });

  it("TC-VAL-018: GET /api/services/:id returns 404 for unknown service ID", async () => {
    const res = await apiRequest(srv.baseUrl, "/services/does-not-exist");
    assert.equal(res.status, 404);
  });

  it("TC-VAL-019: POST /api/applications returns 404 for unknown serviceId", async () => {
    const res = await apiRequest(srv.baseUrl, "/applications", {
      method: "POST",
      token: citizenToken,
      body: { serviceId: "fake-service" }
    });
    assert.equal(res.status, 404);
  });

  it("TC-VAL-020: GET /api/applications/:id returns 404 for nonexistent application ID", async () => {
    const res = await apiRequest(srv.baseUrl, "/applications/CFA-000000", { token: citizenToken });
    assert.equal(res.status, 404);
  });

  it("TC-VAL-021: PATCH /api/applications/:id/documents/:docId blocks cross-user modification (404)", async () => {
    const res = await apiRequest(srv.baseUrl, `/applications/${citizen1AppId}/documents/${citizen1DocId}`, {
      method: "PATCH",
      token: citizen2Token,
      body: { status: "verified" }
    });
    assert.equal(res.status, 404);
  });

  it("TC-VAL-022: [SECURITY/IDOR] GET /api/applications/:id should block another user's application (403/404)", async () => {
    const res = await apiRequest(srv.baseUrl, `/applications/${citizen1AppId}`, { token: citizen2Token });
    assert.ok(res.status === 403 || res.status === 404, `IDOR vulnerability: user 2 read user 1 app with status ${res.status}`);
  });

  it("TC-VAL-023: [ROBUSTNESS] POST /api/eligibility without body should return 400 rather than 500 crash", async () => {
    const res = await apiRequest(srv.baseUrl, "/eligibility", { method: "POST" });
    assert.ok(res.status < 500, `Server crashed with ${res.status} when body omitted`);
  });

  it("TC-VAL-024: [VALIDATION] POST /api/eligibility should reject negative age and income (400)", async () => {
    const res = await apiRequest(srv.baseUrl, "/eligibility", {
      method: "POST",
      body: { age: -10, income: -50000 }
    });
    assert.equal(res.status, 400, `Expected 400 for negative inputs, got ${res.status}`);
  });

  it("TC-VAL-025: [VALIDATION] POST /api/checklist should return 404/400 for unknown serviceId instead of silent fallback", async () => {
    const res = await apiRequest(srv.baseUrl, "/checklist", {
      method: "POST",
      body: { serviceId: "nonexistent-service-xyz" }
    });
    assert.ok(res.status === 400 || res.status === 404, `Expected 400/404 for unknown serviceId, got ${res.status} returning ${res.json?.service?.id}`);
  });

  it("TC-VAL-026: [VALIDATION] PATCH document status should reject arbitrary invalid status values (400)", async () => {
    const res = await apiRequest(srv.baseUrl, `/applications/${citizen1AppId}/documents/${citizen1DocId}`, {
      method: "PATCH",
      token: citizenToken,
      body: { status: "invalid_status_xyz" }
    });
    assert.equal(res.status, 400, `Expected 400 for invalid status enum, got ${res.status}`);
  });

  it("TC-VAL-027: [VALIDATION] POST /api/ocr/verify should reject request with no uploaded file (400)", async () => {
    const res = await apiRequest(srv.baseUrl, "/ocr/verify", {
      method: "POST",
      token: citizenToken,
      body: { documentType: "Aadhaar card" }
    });
    assert.equal(res.status, 400, `Expected 400 when no document file uploaded, got ${res.status}`);
  });

  it("TC-VAL-028: [VALIDATION] POST /api/complaints should reject empty subject and department (400)", async () => {
    const res = await apiRequest(srv.baseUrl, "/complaints", {
      method: "POST",
      token: citizenToken,
      body: { subject: "", department: "" }
    });
    assert.equal(res.status, 400, `Expected 400 for empty complaint fields, got ${res.status}`);
  });

  it("TC-VAL-029: [VALIDATION] POST /api/ocr/verify rejects >8MB upload with 400/413 instead of 500", async () => {
    const form = new FormData();
    const bigBuffer = new Uint8Array(8 * 1024 * 1024 + 1024);
    form.append("document", new Blob([bigBuffer], { type: "application/pdf" }), "oversized.pdf");
    const res = await fetch(`${srv.baseUrl}/ocr/verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: form
    });
    assert.ok(res.status === 400 || res.status === 413, `Expected 400/413 for >8MB file, got ${res.status}`);
  });

  it("TC-VAL-030: CORS allows http://localhost:5173 and blocks unknown origins", async () => {
    const allowed = await fetch(`${srv.baseUrl}/health`, {
      headers: { Origin: "http://localhost:5173" }
    });
    assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:5173");

    const blocked = await fetch(`${srv.baseUrl}/health`, {
      headers: { Origin: "https://evil.example.com" }
    });
    assert.equal(blocked.headers.get("access-control-allow-origin"), null);
  });
});
