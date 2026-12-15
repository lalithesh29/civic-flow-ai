import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { apiRequest, BACKEND_DIR, FRONTEND_DIR, ROOT_DIR, startTestServer } from "./helpers/server-harness.mjs";

describe("Deployment Readiness Tests - CivicFlow Build, Config & Production Safety", () => {
  it("TC-DEP-001: backend compiled artifacts dist/server.js and dist/data.js exist", () => {
    assert.equal(fs.existsSync(path.join(BACKEND_DIR, "dist", "server.js")), true);
    assert.equal(fs.existsSync(path.join(BACKEND_DIR, "dist", "data.js")), true);
  });

  it("TC-DEP-002: frontend production bundle dist/index.html exists", () => {
    assert.equal(fs.existsSync(path.join(FRONTEND_DIR, "dist", "index.html")), true);
  });

  it("TC-DEP-003: root package.json provides unified build and lint orchestration scripts", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
    assert.match(pkg.scripts.build, /backend run build.*frontend run build/);
    assert.match(pkg.scripts.lint, /frontend run lint.*backend run typecheck/);
  });

  it("TC-DEP-004: backend/.env.example documents all required environment variables", () => {
    const envExample = fs.readFileSync(path.join(BACKEND_DIR, ".env.example"), "utf8");
    for (const key of ["PORT=", "JWT_SECRET=", "DATABASE_URL=", "OPENROUTER_API_KEY=", "OPENROUTER_MODEL="]) {
      assert.ok(envExample.includes(key), `Missing ${key} in .env.example`);
    }
  });

  it("TC-DEP-005: [DEPLOY CHECK] backend/.env file should exist for environment configuration", () => {
    assert.equal(fs.existsSync(path.join(BACKEND_DIR, ".env")), true, "backend/.env is missing (running on insecure defaults/in-memory fallback)");
  });

  it("TC-DEP-006: .gitignore files protect .env, node_modules, dist, and uploads", () => {
    const backendGitignore = fs.readFileSync(path.join(BACKEND_DIR, ".gitignore"), "utf8");
    const frontendGitignore = fs.readFileSync(path.join(FRONTEND_DIR, ".gitignore"), "utf8");
    for (const entry of [".env", "node_modules", "dist", "uploads"]) {
      assert.ok(backendGitignore.includes(entry), `Missing ${entry} in backend/.gitignore`);
    }
    for (const entry of ["node_modules", "dist"]) {
      assert.ok(frontendGitignore.includes(entry), `Missing ${entry} in frontend/.gitignore`);
    }
  });

  it("TC-DEP-007: backend/uploads directory exists for multer temporary file storage", () => {
    assert.equal(fs.existsSync(path.join(BACKEND_DIR, "uploads")), true);
  });

  it("TC-DEP-008: [SECURITY CHECK] server.ts should fail fast if JWT_SECRET is unset in production instead of using hardcoded fallback", () => {
    const serverTs = fs.readFileSync(path.join(BACKEND_DIR, "src", "server.ts"), "utf8");
    const hasHardcodedFallback = serverTs.includes('"dev-civicflow-secret"') && !serverTs.includes('NODE_ENV === "production"');
    assert.equal(hasHardcodedFallback, false, "server.ts silently falls back to hardcoded 'dev-civicflow-secret' even in production");
  });

  it("TC-DEP-009: [PERSISTENCE CHECK] server.ts should persist complaints to Postgres when DATABASE_URL is configured", () => {
    const serverTs = fs.readFileSync(path.join(BACKEND_DIR, "src", "server.ts"), "utf8");
    assert.match(serverTs, /create table if not exists civic_complaints/i, "Complaints are only stored in volatile in-memory Map, not Postgres");
  });

  it("TC-DEP-010: [FEATURE PARITY] server.ts should invoke tesseract.js OCR engine rather than Math.random() stub", () => {
    const serverTs = fs.readFileSync(path.join(BACKEND_DIR, "src", "server.ts"), "utf8");
    assert.match(serverTs, /tesseract\.js/, "tesseract.js is installed in dependencies but unused; /api/ocr/verify uses Math.random()");
  });

  it("TC-DEP-011: [CONFIG CHECK] frontend/.env.android should not hardcode a private LAN IP for production builds", () => {
    const androidEnv = fs.readFileSync(path.join(FRONTEND_DIR, ".env.android"), "utf8");
    assert.equal(/10\.\d+\.\d+\.\d+|192\.168\./.test(androidEnv), false, `Hardcoded private LAN IP found in .env.android: ${androidEnv.trim()}`);
  });

  it("TC-DEP-012: compiled backend boots cleanly and serves GET /api/health within startup timeout", async () => {
    const srv = await startTestServer();
    try {
      const res = await apiRequest(srv.baseUrl, "/health");
      assert.equal(res.status, 200);
      assert.equal(res.json.ok, true);
    } finally {
      await srv.stop();
    }
  });
});
