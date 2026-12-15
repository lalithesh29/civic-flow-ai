import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { apiRequest, startTestServer } from "./helpers/server-harness.mjs";

let srv;
let citizenToken = "";
let citizen2Token = "";
let adminToken = "";
let createdApp = null;

describe("Functional Tests - CivicFlow End-to-End API Journeys", () => {
  before(async () => {
    srv = await startTestServer();
  });

  after(async () => {
    if (srv) await srv.stop();
  });

  it("TC-FUNC-001: GET /api/health reports operational status and fallback flags", async () => {
    const res = await apiRequest(srv.baseUrl, "/health");
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, db: false, ai: false });
  });

  it("TC-FUNC-002: GET /api/meta returns 7 languages and 23 feature identifiers", async () => {
    const res = await apiRequest(srv.baseUrl, "/meta");
    assert.equal(res.status, 200);
    assert.equal(res.json.languages.length, 7);
    assert.equal(res.json.features.length, 23);
  });

  it("TC-FUNC-003: GET /api/services returns all 18 civic services", async () => {
    const res = await apiRequest(srv.baseUrl, "/services");
    assert.equal(res.status, 200);
    assert.equal(res.json.length, 18);
  });

  it("TC-FUNC-004: GET /api/services/income-certificate returns service details", async () => {
    const res = await apiRequest(srv.baseUrl, "/services/income-certificate");
    assert.equal(res.status, 200);
    assert.equal(res.json.title, "Income Certificate");
    assert.equal(res.json.department, "Revenue Department");
  });

  it("TC-FUNC-005: POST /api/auth/register creates citizen and omits passwordHash", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Aarav Citizen", email: "aarav@civicflow.test", password: "Citizen@123" }
    });
    assert.equal(res.status, 200);
    assert.ok(res.json.token);
    assert.equal(res.json.user.role, "citizen");
    assert.equal("passwordHash" in res.json.user, false);
    citizenToken = res.json.token;
  });

  it("TC-FUNC-006: GET /api/me returns current authenticated citizen profile", async () => {
    const res = await apiRequest(srv.baseUrl, "/me", { token: citizenToken });
    assert.equal(res.status, 200);
    assert.equal(res.json.email, "aarav@civicflow.test");
    assert.equal(res.json.name, "Aarav Citizen");
  });

  it("TC-FUNC-007: POST /api/auth/login authenticates registered citizen", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/login", {
      method: "POST",
      body: { email: "aarav@civicflow.test", password: "Citizen@123" }
    });
    assert.equal(res.status, 200);
    assert.ok(res.json.token);
    assert.equal(res.json.user.email, "aarav@civicflow.test");
  });

  it("TC-FUNC-008: POST /api/auth/login authenticates seeded demo admin", async () => {
    const res = await apiRequest(srv.baseUrl, "/auth/login", {
      method: "POST",
      body: { email: "admin@civicflow.ai", password: "Admin@123" }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.user.role, "admin");
    adminToken = res.json.token;
  });

  it("TC-FUNC-009: GET /api/admin/overview returns metrics and 18 department queues for admin", async () => {
    const res = await apiRequest(srv.baseUrl, "/admin/overview", { token: adminToken });
    assert.equal(res.status, 200);
    assert.equal(typeof res.json.metrics.applications, "number");
    assert.equal(res.json.queues.length, 18);
  });

  it("TC-FUNC-010: POST /api/eligibility scores senior low-income citizen accurately", async () => {
    const res = await apiRequest(srv.baseUrl, "/eligibility", {
      method: "POST",
      body: { age: 66, income: 120000, ownsProperty: false }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.score, 82);
    const senior = res.json.eligible.find((x) => x.service.id === "senior-pension");
    assert.ok(senior);
    assert.equal(senior.eligible, true);
  });

  it("TC-FUNC-011: POST /api/eligibility marks senior-pension ineligible when age < 60", async () => {
    const res = await apiRequest(srv.baseUrl, "/eligibility", {
      method: "POST",
      body: { age: 45, income: 100000, ownsProperty: false }
    });
    assert.equal(res.status, 200);
    const senior = res.json.eligible.find((x) => x.service.id === "senior-pension");
    if (senior) {
      assert.equal(senior.eligible, false);
      assert.match(senior.reason, /60\+/);
    } else {
      assert.equal(res.json.eligible.length, 4);
    }
  });

  it("TC-FUNC-012: POST /api/recommendations returns 4 ranked items with matchReasons and AI summary", async () => {
    const res = await apiRequest(srv.baseUrl, "/recommendations", {
      method: "POST",
      token: citizenToken,
      body: { age: 24, income: 180000, ownsProperty: false }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.recommendations.length, 4);
    assert.equal(res.json.recommendations[0].matchReasons.length, 3);
    assert.ok(res.json.summary.length > 20);
  });

  it("TC-FUNC-013: POST /api/checklist generates document checklist, tips, and readiness score", async () => {
    const res = await apiRequest(srv.baseUrl, "/checklist", {
      method: "POST",
      body: { serviceId: "scholarship-application" }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.service.id, "scholarship-application");
    assert.equal(res.json.checklist.length, 6);
    assert.equal(res.json.tips.length, 3);
    assert.equal(res.json.estimatedReadiness, 46);
  });

  it("TC-FUNC-014: POST /api/checklist emits Aadhaar-specific validation instruction", async () => {
    const res = await apiRequest(srv.baseUrl, "/checklist", {
      method: "POST",
      body: { serviceId: "income-certificate" }
    });
    assert.equal(res.status, 200);
    const aadhaar = res.json.checklist.find((d) => d.name.toLowerCase().includes("aadhaar"));
    assert.ok(aadhaar);
    assert.match(aadhaar.validation, /last 4 digits/i);
  });

  it("TC-FUNC-015: POST /api/applications creates application record with draft and timeline", async () => {
    const res = await apiRequest(srv.baseUrl, "/applications", {
      method: "POST",
      token: citizenToken,
      body: { serviceId: "income-certificate", purpose: "University scholarship", documentQuality: 85 }
    });
    assert.equal(res.status, 200);
    assert.match(res.json.id, /^CFA-\d{6}$/);
    assert.equal(res.json.status, "Document pre-check");
    assert.equal(res.json.progress, 42);
    assert.equal(res.json.timeline.length, 5);
    assert.match(res.json.draft, /Income Certificate/);
    assert.match(res.json.draft, /University scholarship/);
    createdApp = res.json;
  });

  it("TC-FUNC-016: POST /api/applications initializes first 2 docs verified and remaining missing", async () => {
    assert.equal(createdApp.documents.length, 4);
    assert.equal(createdApp.documents[0].status, "verified");
    assert.equal(createdApp.documents[1].status, "verified");
    assert.equal(createdApp.documents[2].status, "missing");
    assert.equal(createdApp.documents[3].status, "missing");
  });

  it("TC-FUNC-017: GET /api/applications isolates applications per authenticated user", async () => {
    const r2 = await apiRequest(srv.baseUrl, "/auth/register", {
      method: "POST",
      body: { name: "Second User", email: "second@civicflow.test", password: "Password@123" }
    });
    citizen2Token = r2.json.token;

    const list1 = await apiRequest(srv.baseUrl, "/applications", { token: citizenToken });
    const list2 = await apiRequest(srv.baseUrl, "/applications", { token: citizen2Token });
    assert.equal(list1.json.length, 1);
    assert.equal(list2.json.length, 0);
  });

  it("TC-FUNC-018: GET /api/applications/:id retrieves created application for owner", async () => {
    const res = await apiRequest(srv.baseUrl, `/applications/${createdApp.id}`, { token: citizenToken });
    assert.equal(res.status, 200);
    assert.equal(res.json.id, createdApp.id);
  });

  it("TC-FUNC-019: GET /api/dashboard summarizes metrics, nextActions, and recentApplications", async () => {
    const res = await apiRequest(srv.baseUrl, "/dashboard", { token: citizenToken });
    assert.equal(res.status, 200);
    assert.equal(res.json.metrics.openApplications, 1);
    assert.equal(res.json.metrics.verifiedDocuments, 2);
    assert.equal(res.json.metrics.missingDocuments, 2);
    assert.equal(res.json.nextActions.length, 2);
    assert.equal(res.json.recentApplications.length, 1);
  });

  it("TC-FUNC-020: PATCH /api/applications/:id/documents/:docId updates status and recalculates progress", async () => {
    const docToVerify = createdApp.documents[2];
    const res = await apiRequest(srv.baseUrl, `/applications/${createdApp.id}/documents/${docToVerify.id}`, {
      method: "PATCH",
      token: citizenToken,
      body: { status: "verified" }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.progress, 69); // 35 + Math.round((3/4)*45) = 69
    assert.equal(res.json.status, "Document pre-check");
  });

  it("TC-FUNC-021: Verifying final missing document transitions status to Officer review", async () => {
    const lastDoc = createdApp.documents[3];
    const res = await apiRequest(srv.baseUrl, `/applications/${createdApp.id}/documents/${lastDoc.id}`, {
      method: "PATCH",
      token: citizenToken,
      body: { status: "verified" }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.progress, 80); // 35 + 45 = 80
    assert.equal(res.json.status, "Officer review");
    const reviewStep = res.json.timeline.find((t) => t.label === "Officer review");
    assert.equal(reviewStep.done, true);
  });

  it("TC-FUNC-022: GET /api/dashboard reflects 0 missing documents after full verification", async () => {
    const res = await apiRequest(srv.baseUrl, "/dashboard", { token: citizenToken });
    assert.equal(res.status, 200);
    assert.equal(res.json.metrics.verifiedDocuments, 4);
    assert.equal(res.json.metrics.missingDocuments, 0);
    assert.equal(res.json.nextActions.length, 0);
  });

  it("TC-FUNC-023: POST /api/ocr/verify processes uploaded document and returns structured checks", async () => {
    const form = new FormData();
    form.append("document", new Blob(["sample aadhaar text"], { type: "text/plain" }), "aadhaar-scan.png");
    form.append("documentType", "Aadhaar card");

    const res = await fetch(`${srv.baseUrl}/ocr/verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: form
    });
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.fileName, "aadhaar-scan.png");
    assert.ok(json.confidence >= 82 && json.confidence <= 95);
    assert.equal(json.checks.length, 4);
    assert.equal(json.extracted.name, "Aarav Citizen");
  });

  it("TC-FUNC-024: POST /api/delay-prediction computes low delay risk for optimal parameters", async () => {
    const res = await apiRequest(srv.baseUrl, "/delay-prediction", {
      method: "POST",
      body: { urgency: 10, documentQuality: 95, departmentLoad: 20 }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.label, "Low delay risk");
    assert.equal(res.json.drivers.length, 3);
  });

  it("TC-FUNC-025: POST /api/delay-prediction computes High delay risk for overloaded queue", async () => {
    const res = await apiRequest(srv.baseUrl, "/delay-prediction", {
      method: "POST",
      body: { urgency: 95, documentQuality: 20, departmentLoad: 95 }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.label, "High delay risk");
    assert.ok(res.json.risk > 65);
  });

  it("TC-FUNC-026: POST /api/chat answers citizen query with suggested services and quick actions", async () => {
    const res = await apiRequest(srv.baseUrl, "/chat", {
      method: "POST",
      token: citizenToken,
      body: { message: "How do I apply for income certificate?", income: 150000, age: 25 }
    });
    assert.equal(res.status, 200);
    assert.match(res.json.reply, /Income Certificate/);
    assert.equal(res.json.suggestedServices.length, 2);
    assert.equal(res.json.actions.length, 4);
  });

  it("TC-FUNC-027: POST /api/assistant/application-plan returns 4 steps, 2 blockers, and readinessScore", async () => {
    const res = await apiRequest(srv.baseUrl, "/assistant/application-plan", {
      method: "POST",
      token: citizenToken,
      body: { serviceId: "pan-card-services", purpose: "Employment tax filing" }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.service.id, "pan-card-services");
    assert.equal(res.json.steps.length, 4);
    assert.equal(res.json.blockers.length, 2);
    assert.equal(res.json.readinessScore, 68); // 96 - 4*7
  });

  it("TC-FUNC-028: POST /api/translate translates text with target language prefix in fallback mode", async () => {
    const res = await apiRequest(srv.baseUrl, "/translate", {
      method: "POST",
      token: citizenToken,
      body: { language: "Marathi", text: "Please verify Aadhaar card" }
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.language, "Marathi");
    assert.equal(res.json.translated, "[Marathi] Please verify Aadhaar card");
  });

  it("TC-FUNC-029: POST /api/complaints/draft generates escalation draft with High priority for linked app", async () => {
    const res = await apiRequest(srv.baseUrl, "/complaints/draft", {
      method: "POST",
      token: citizenToken,
      body: { applicationId: createdApp.id, subject: "Delayed verification", department: "Revenue Department", priority: "High" }
    });
    assert.equal(res.status, 200);
    assert.match(res.json.draft, /Delayed verification/);
    assert.equal(res.json.escalationPath.length, 3);
    assert.equal(res.json.suggestedPriority, "High");
  });

  it("TC-FUNC-030: POST /api/complaints creates CMP record and GET /api/notifications returns alerts", async () => {
    const cmp = await apiRequest(srv.baseUrl, "/complaints", {
      method: "POST",
      token: citizenToken,
      body: { subject: "SLA breach", department: "Revenue Department", priority: "Urgent", draft: "Please escalate." }
    });
    assert.equal(cmp.status, 200);
    assert.match(cmp.json.id, /^CMP-\d{5}$/);
    assert.equal(cmp.json.status, "Acknowledged");

    const notes = await apiRequest(srv.baseUrl, "/notifications", { token: citizenToken });
    assert.equal(notes.status, 200);
    assert.equal(notes.json.length, 2);
  });
});
