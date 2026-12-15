import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { FRONTEND_DIR } from "./helpers/server-harness.mjs";

const indexHtml = fs.readFileSync(path.join(FRONTEND_DIR, "index.html"), "utf8");
const indexCss = fs.readFileSync(path.join(FRONTEND_DIR, "src", "index.css"), "utf8");
const appTsx = fs.readFileSync(path.join(FRONTEND_DIR, "src", "App.tsx"), "utf8");
const capConfig = fs.readFileSync(path.join(FRONTEND_DIR, "capacitor.config.ts"), "utf8");

describe("UI/UX, Accessibility, Responsive & Bundle Tests - CivicFlow Frontend", () => {
  it("TC-UIUX-001: index.html configures UTF-8 charset and responsive viewport meta", () => {
    assert.match(indexHtml, /<meta\s+charset=["']UTF-8["']/i);
    assert.match(indexHtml, /<meta\s+name=["']viewport["']\s+content=["']width=device-width,\s*initial-scale=1\.0["']/i);
  });

  it("TC-UIUX-002: [UX DEFECT] index.html <title> should be branded CivicFlow AI instead of generic 'frontend'", () => {
    const titleMatch = indexHtml.match(/<title>(.*?)<\/title>/i);
    assert.ok(titleMatch, "Missing <title> tag");
    assert.notEqual(titleMatch[1].trim().toLowerCase(), "frontend", "Page title is still default 'frontend'");
  });

  it("TC-UIUX-003: index.html renders React root mount node #root", () => {
    assert.match(indexHtml, /<div\s+id=["']root["']\s*><\/div>/);
  });

  it("TC-UIUX-004: index.css prevents horizontal scroll overflow on html and body", () => {
    assert.match(indexCss, /html\s*\{[^}]*overflow-x:\s*hidden/s);
    assert.match(indexCss, /body\s*\{[^}]*overflow-x:\s*hidden/s);
  });

  it("TC-UIUX-005: index.css supports narrow 320px mobile viewports", () => {
    assert.match(indexCss, /min-width:\s*320px/);
  });

  it("TC-UIUX-006: index.css defines mobile breakpoint (@media max-width: 640px) with full-width CTAs and clamp typography", () => {
    assert.match(indexCss, /@media\s*\(max-width:\s*640px\)/);
    assert.match(indexCss, /\.hero-title\s*\{[^}]*clamp\(/s);
    assert.match(indexCss, /\.neon-button,\s*\.ghost-button\s*\{[^}]*width:\s*100%/s);
  });

  it("TC-UIUX-007: index.css configures touch-action manipulation and tap highlight suppression", () => {
    assert.match(indexCss, /touch-action:\s*manipulation/);
    assert.match(indexCss, /-webkit-tap-highlight-color:\s*transparent/);
  });

  it("TC-UIUX-008: index.css provides .mobile-safe-text overflow-wrap: anywhere for long IDs and drafts", () => {
    assert.match(indexCss, /\.mobile-safe-text\s*\{[^}]*overflow-wrap:\s*anywhere/s);
  });

  it("TC-UIUX-009: App.tsx registers all 8 core application routes", () => {
    for (const routePath of ['"/"', '"/auth"', '"/dashboard"', '"/eligibility"', '"/services"', '"/documents"', '"/assistant"', '"/tracking"']) {
      assert.ok(appTsx.includes(`path=${routePath}`), `Missing route ${routePath}`);
    }
  });

  it("TC-UIUX-010: [UX DEFECT] App.tsx <Routes> should include a catch-all '*' 404 fallback route", () => {
    assert.match(appTsx, /<Route\s+path=["']\*["']/, "Missing wildcard '*' 404 fallback route");
  });

  it("TC-UIUX-011: [UX DEFECT] App.tsx should provide an /admin route matching AuthPage's advertised 'Role-based admin panel'", () => {
    assert.match(appTsx, /path=["']\/admin["']/, "AuthPage advertises Role-based admin panel, but /admin route is missing");
  });

  it("TC-UIUX-012: protected citizen routes are guarded by <Protected auth={auth}>", () => {
    for (const routePath of ["/dashboard", "/eligibility", "/services", "/documents", "/assistant", "/tracking"]) {
      const pattern = new RegExp(`path="${routePath}"\\s+element=\\{<Protected\\s+auth=\\{auth\\}>`);
      assert.match(appTsx, pattern, `Route ${routePath} is not wrapped in <Protected>`);
    }
  });

  it("TC-UIUX-013: desktop header navigation renders all 7 primary navigation items", () => {
    for (const label of ['"Home"', '"Eligibility"', '"Services"', '"Documents"', '"Dashboard"', '"Assistant"', '"Tracking"']) {
      assert.ok(appTsx.includes(label), `Missing nav link ${label}`);
    }
  });

  it("TC-UIUX-014: [MOBILE UX DEFECT] mobile hamburger drawer should expose Sign in / Logout button", () => {
    const mobileMenuMatch = appTsx.match(/\{open && <div[^>]*>([\s\S]*?)<\/div>\}/);
    assert.ok(mobileMenuMatch, "Mobile menu block not found");
    assert.match(mobileMenuMatch[1], /(Sign in|Logout)/, "Mobile drawer omits Sign in / Logout controls");
  });

  it("TC-UIUX-015: [BUG] axios attaches Authorization token synchronously before child effects run", () => {
    const hasInterceptor = /api\.interceptors\.request\.use\(/.test(appTsx);
    const useAuthMatch = appTsx.match(/function useAuth\(\)[\s\S]*?\n\}/);
    const beforeEffect = useAuthMatch ? useAuthMatch[0].split("useEffect(")[0] : "";
    const hasSyncDefault = /api\.defaults\.headers\.common\.Authorization/.test(beforeEffect);
    assert.ok(hasInterceptor || hasSyncDefault, "Authorization header is only set in useEffect, causing 401 race on child mount/reload");
  });

  it("TC-UIUX-016: [A11Y DEFECT] icon-only buttons (mobile menu, voice mic, chat send) should include aria-label", () => {
    const hasMenuAria = /aria-label=.*menu/i.test(appTsx);
    const hasMicAria = /aria-label=.*(voice|mic)/i.test(appTsx);
    const hasSendAria = /aria-label=.*send/i.test(appTsx);
    assert.ok(hasMenuAria && hasMicAria && hasSendAria, "Icon-only buttons lack accessible aria-label attributes");
  });

  it("TC-UIUX-017: [RESILIENCE DEFECT] Three.js <Scene /> Canvas should include an ErrorBoundary fallback for non-WebGL browsers", () => {
    assert.match(appTsx, /ErrorBoundary|componentDidCatch|getDerivedStateFromError/, "No ErrorBoundary protects WebGL Three.js Canvas");
  });

  it("TC-UIUX-018: [COPY CONSISTENCY] Home hero service count matches impactStats workflow count", () => {
    const has18 = appTsx.includes('["18", "service journeys"]');
    const has20Plus = appTsx.includes('["20+", "service workflows"');
    assert.equal(has18 && has20Plus, false, "Hero says '18 service journeys' while impactStats says '20+ service workflows'");
  });

  it("TC-UIUX-019: [UX VALIDATION] AuthPage password input should enforce minLength={6} client-side matching backend Zod", () => {
    const passwordInput = appTsx.match(/<input[^>]*name="password"[^>]*>/);
    assert.ok(passwordInput, "Password input not found");
    assert.match(passwordInput[0], /minLength=\{?6\}?/, "Password input lacks minLength={6} client-side constraint");
  });

  it("TC-UIUX-020: ServicesPage implements live search query and category filtering", () => {
    assert.match(appTsx, /setQuery\(e\.target\.value\)/);
    assert.match(appTsx, /setCategory\(item\)/);
    assert.match(appTsx, /category === "All" \|\| s\.category === category/);
  });

  it("TC-UIUX-021: DocumentsPage implements checklist selector and OCR pass/fix badges", () => {
    assert.match(appTsx, /function DocumentsPage\(\)/);
    assert.match(appTsx, /name="documentType"/);
    assert.match(appTsx, /check\.ok \? "Pass" : "Fix"/);
  });

  it("TC-UIUX-022: AssistantPage supports Web Speech API with graceful unsupported-browser message", () => {
    assert.match(appTsx, /webkitSpeechRecognition/);
    assert.match(appTsx, /Voice recognition is not supported in this browser\./);
    assert.match(appTsx, /\["Hindi", "Marathi", "Tamil"\]/);
  });

  it("TC-UIUX-023: [UX DEFECT] TrackingPage complaint submission form should stay synced with generated complaint draft inputs", () => {
    const trackingBlock = appTsx.match(/function TrackingPage\(\)[\s\S]*?\n\}/)?.[0] || "";
    const subjectInputs = trackingBlock.match(/name="subject"/g) || [];
    assert.equal(subjectInputs.length, 1, "TrackingPage has two disconnected subject inputs across Draft and Submit complaint forms");
  });

  it("TC-UIUX-024: [UX DEFECT] Dashboard uploadAction should use try/catch/finally so uploading spinner never locks on API failure", () => {
    const uploadBlock = appTsx.match(/async function uploadAction[\s\S]*?\n  \}/)?.[0] || "";
    assert.match(uploadBlock, /finally\s*\{/, "uploadAction lacks try/finally error recovery");
  });

  it("TC-UIUX-025: production build dist/index.html links valid existing JS and CSS bundles", () => {
    const distHtml = fs.readFileSync(path.join(FRONTEND_DIR, "dist", "index.html"), "utf8");
    const jsMatch = distHtml.match(/src="(\/assets\/[^"]+\.js)"/);
    const cssMatch = distHtml.match(/href="(\/assets\/[^"]+\.css)"/);
    assert.ok(jsMatch && cssMatch, "Missing built JS/CSS references in dist/index.html");
    assert.equal(fs.existsSync(path.join(FRONTEND_DIR, "dist", jsMatch[1].slice(1))), true);
    assert.equal(fs.existsSync(path.join(FRONTEND_DIR, "dist", cssMatch[1].slice(1))), true);
  });

  it("TC-UIUX-026: compiled production CSS preserves custom theme classes (.glass, .panel, .neon-button)", () => {
    const assetsDir = path.join(FRONTEND_DIR, "dist", "assets");
    const cssFile = fs.readdirSync(assetsDir).find((f) => f.endsWith(".css"));
    assert.ok(cssFile, "Built CSS file missing");
    const css = fs.readFileSync(path.join(assetsDir, cssFile), "utf8");
    assert.ok(css.includes(".glass") && css.includes(".panel") && css.includes(".neon-button"));
  });

  it("TC-UIUX-027: [PERF BUDGET] main application JS entry bundle should be <= 500 kB minified (code-split)", () => {
    const assetsDir = path.join(FRONTEND_DIR, "dist", "assets");
    const entryJs = fs.readdirSync(assetsDir).find((f) => /^index-.*\.js$/.test(f));
    assert.ok(entryJs, "Main index-*.js entry chunk not found");
    const bytes = fs.statSync(path.join(assetsDir, entryJs)).size;
    assert.ok(bytes <= 500 * 1024, `Main entry JS bundle is ${(bytes / 1024).toFixed(1)} kB (> 500 kB budget)`);
  });

  it("TC-UIUX-028: Capacitor mobile build webDir and androidScheme align with Vite dist and backend CORS", () => {
    assert.match(capConfig, /webDir:\s*["']dist["']/);
    assert.match(capConfig, /androidScheme:\s*["']https["']/);
  });
});
