import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { BACKEND_DIR, FRONTEND_DIR, ROOT_DIR } from "./helpers/server-harness.mjs";

const require = createRequire(import.meta.url);
const { services, languages, recommendServices } = require(path.join(BACKEND_DIR, "dist", "data.js"));

describe("Unit Tests - CivicFlow Data & Core Logic", () => {
  it("TC-UNIT-001: services catalog contains exactly 18 public services", () => {
    assert.equal(Array.isArray(services), true);
    assert.equal(services.length, 18);
  });

  it("TC-UNIT-002: every service has unique non-empty id", () => {
    const ids = services.map((s) => s.id);
    assert.equal(new Set(ids).size, services.length);
    for (const id of ids) assert.equal(typeof id === "string" && id.trim().length > 0, true);
  });

  it("TC-UNIT-003: every service has unique non-empty title", () => {
    const titles = services.map((s) => s.title);
    assert.equal(new Set(titles).size, services.length);
    for (const title of titles) assert.equal(typeof title === "string" && title.trim().length > 0, true);
  });

  it("TC-UNIT-004: every service has required metadata fields (department, category, duration, fee, description)", () => {
    for (const s of services) {
      assert.ok(s.department && typeof s.department === "string", `Missing department for ${s.id}`);
      assert.ok(s.category && typeof s.category === "string", `Missing category for ${s.id}`);
      assert.ok(s.duration && typeof s.duration === "string", `Missing duration for ${s.id}`);
      assert.ok(s.fee && typeof s.fee === "string", `Missing fee for ${s.id}`);
      assert.ok(s.description && typeof s.description === "string", `Missing description for ${s.id}`);
    }
  });

  it("TC-UNIT-005: every service popularity is a valid number between 0 and 100", () => {
    for (const s of services) {
      assert.equal(typeof s.popularity, "number");
      assert.ok(s.popularity >= 0 && s.popularity <= 100, `Out-of-range popularity for ${s.id}: ${s.popularity}`);
    }
  });

  it("TC-UNIT-006: every service lists at least 3 required documents", () => {
    for (const s of services) {
      assert.equal(Array.isArray(s.documents), true);
      assert.ok(s.documents.length >= 3, `Service ${s.id} has fewer than 3 documents`);
      for (const doc of s.documents) {
        assert.equal(typeof doc === "string" && doc.trim().length > 0, true);
      }
    }
  });

  it("TC-UNIT-007: service categories cover all 9 expected civic domains", () => {
    const categories = new Set(services.map((s) => s.category));
    const expected = ["Certificates", "Family Services", "Urban Services", "Benefits", "Utilities", "Identity", "Education", "Employment", "Health"];
    for (const cat of expected) {
      assert.equal(categories.has(cat), true, `Missing category ${cat}`);
    }
  });

  it("TC-UNIT-008: languages list contains 7 unique supported languages", () => {
    assert.equal(Array.isArray(languages), true);
    assert.equal(languages.length, 7);
    assert.equal(new Set(languages).size, 7);
    assert.deepEqual(languages, ["English", "Hindi", "Marathi", "Tamil", "Telugu", "Bengali", "Kannada"]);
  });

  it("TC-UNIT-009: recommendServices returns exactly 4 recommendations", () => {
    const recs = recommendServices({ age: 30, income: 200000, ownsProperty: false });
    assert.equal(recs.length, 4);
  });

  it("TC-UNIT-010: recommendServices returns items sorted descending by score", () => {
    const recs = recommendServices({ age: 40, income: 150000, ownsProperty: true });
    for (let i = 1; i < recs.length; i++) {
      assert.ok(recs[i - 1].score >= recs[i].score, "Recommendations not sorted descending");
    }
  });

  it("TC-UNIT-011: recommendServices caps all scores at 100", () => {
    const recs = recommendServices({ age: 70, income: 50000, ownsProperty: true });
    for (const r of recs) {
      assert.ok(r.score <= 100 && r.score >= 0, `Invalid score ${r.score} for ${r.id}`);
    }
  });

  it("TC-UNIT-012: recommendServices with empty profile ranks by base popularity", () => {
    const recs = recommendServices({});
    assert.deepEqual(
      recs.map((r) => r.id),
      ["aadhaar-services", "birth-certificate", "scholarship-application", "income-certificate"]
    );
  });

  it("TC-UNIT-013: recommendServices boosts senior-pension to score 100 when age >= 60", () => {
    const recs = recommendServices({ age: 60 });
    const senior = recs.find((r) => r.id === "senior-pension");
    assert.ok(senior, "senior-pension should be in top 4 at age 60");
    assert.equal(senior.score, 100);
  });

  it("TC-UNIT-014: recommendServices does not apply +35 senior boost at age 59", () => {
    const recs = recommendServices({ age: 59 });
    const senior = recs.find((r) => r.id === "senior-pension");
    assert.equal(senior, undefined, "senior-pension should not outrank top 4 at age 59 without income boost");
  });

  it("TC-UNIT-015: recommendServices applies +24 low-income boost when 0 < income < 300000", () => {
    const recs = recommendServices({ income: 299999 });
    const ids = recs.map((r) => r.id);
    assert.ok(ids.includes("income-certificate"));
    assert.ok(ids.includes("scholarship-application"));
    for (const r of recs) assert.equal(r.score, 100);
  });

  it("TC-UNIT-016: recommendServices does not apply low-income boost at income boundary 300000", () => {
    const recs = recommendServices({ income: 300000 });
    assert.deepEqual(
      recs.map((r) => r.id),
      ["aadhaar-services", "birth-certificate", "scholarship-application", "income-certificate"]
    );
    assert.equal(recs[0].score, 98);
  });

  it("TC-UNIT-017: recommendServices does not apply low-income boost when income is 0", () => {
    const recs = recommendServices({ income: 0 });
    assert.equal(recs[0].score, 98);
  });

  it("TC-UNIT-018: recommendServices does not apply low-income boost when income is negative", () => {
    const recs = recommendServices({ income: -10000 });
    assert.equal(recs[0].score, 98);
  });

  it("TC-UNIT-019: recommendServices boosts property-tax and water-connection when ownsProperty is true", () => {
    const recs = recommendServices({ ownsProperty: true });
    const ids = recs.map((r) => r.id);
    assert.ok(ids.includes("property-tax"), "property-tax should be recommended for property owners");
    assert.ok(ids.includes("water-connection"), "water-connection should be recommended for property owners");
  });

  it("TC-UNIT-020: recommendServices does not boost property services when ownsProperty is false", () => {
    const recs = recommendServices({ ownsProperty: false });
    const ids = recs.map((r) => r.id);
    assert.equal(ids.includes("property-tax"), false);
    assert.equal(ids.includes("water-connection"), false);
  });

  it("TC-UNIT-021: recommendServices applies +12 adult boost at age 18 boundary", () => {
    const recs = recommendServices({ age: 18 });
    const ids = recs.map((r) => r.id);
    assert.ok(ids.includes("pan-card-services"), "pan-card-services (90+12=100) should appear at age 18");
    assert.ok(ids.includes("voter-id-services"), "voter-id-services (88+12=100) should appear at age 18");
  });

  it("TC-UNIT-022: recommendServices does not apply +12 adult boost at age 17", () => {
    const recs = recommendServices({ age: 17 });
    const ids = recs.map((r) => r.id);
    assert.equal(ids.includes("pan-card-services"), false);
    assert.equal(ids.includes("voter-id-services"), false);
  });

  it("TC-UNIT-023: recommendServices safely handles non-numeric strings without NaN scores", () => {
    const recs = recommendServices({ age: "invalid", income: "abc" });
    assert.equal(recs.length, 4);
    for (const r of recs) assert.equal(Number.isNaN(r.score), false);
  });

  it("TC-UNIT-024: recommendServices preserves original Service fields alongside score", () => {
    const recs = recommendServices({ age: 25 });
    for (const r of recs) {
      assert.ok("id" in r && "title" in r && "department" in r && "documents" in r && "score" in r);
    }
  });

  it("TC-UNIT-025: root package.json exposes dev, build, and lint scripts", () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
    assert.ok(rootPkg.scripts["dev:backend"]);
    assert.ok(rootPkg.scripts["dev:frontend"]);
    assert.ok(rootPkg.scripts.build);
    assert.ok(rootPkg.scripts.lint);
  });

  it("TC-UNIT-026: backend package.json uses commonjs and declares core runtime dependencies", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(BACKEND_DIR, "package.json"), "utf8"));
    assert.equal(pkg.type, "commonjs");
    for (const dep of ["express", "bcryptjs", "jsonwebtoken", "multer", "pg", "zod", "openai", "cors"]) {
      assert.ok(pkg.dependencies[dep], `Missing backend dependency ${dep}`);
    }
  });

  it("TC-UNIT-027: frontend package.json uses ESM and declares React 19, Router, Three.js, Axios", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(FRONTEND_DIR, "package.json"), "utf8"));
    assert.equal(pkg.type, "module");
    for (const dep of ["react", "react-dom", "react-router-dom", "axios", "three", "framer-motion", "lucide-react"]) {
      assert.ok(pkg.dependencies[dep], `Missing frontend dependency ${dep}`);
    }
  });

  it("TC-UNIT-028: backend tsconfig enforces strict mode", () => {
    const tsconfig = JSON.parse(fs.readFileSync(path.join(BACKEND_DIR, "tsconfig.json"), "utf8"));
    assert.equal(tsconfig.compilerOptions.strict, true);
  });

  it("TC-UNIT-029: frontend tsconfig enforces unused locals and parameters checks", () => {
    const raw = fs.readFileSync(path.join(FRONTEND_DIR, "tsconfig.app.json"), "utf8");
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, "");
    const tsconfig = JSON.parse(stripped);
    assert.equal(tsconfig.compilerOptions.noUnusedLocals, true);
    assert.equal(tsconfig.compilerOptions.noUnusedParameters, true);
  });

  it("TC-UNIT-030: capacitor config specifies com.civicflow.ai appId and dist webDir", () => {
    const capCfg = fs.readFileSync(path.join(FRONTEND_DIR, "capacitor.config.ts"), "utf8");
    assert.match(capCfg, /appId:\s*["']com\.civicflow\.ai["']/);
    assert.match(capCfg, /webDir:\s*["']dist["']/);
  });
});
