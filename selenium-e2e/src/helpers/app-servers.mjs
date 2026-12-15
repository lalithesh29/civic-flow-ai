import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SELENIUM_DIR = path.resolve(__dirname, "..", "..");
export const PROJECT_ROOT = path.resolve(SELENIUM_DIR, "..");
export const BACKEND_DIR = path.join(PROJECT_ROOT, "backend");
export const FRONTEND_DIST = path.join(PROJECT_ROOT, "frontend", "dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2"
};

async function isHealthOk(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

export async function startAppServers() {
  const apiPort = Number(process.env.BACKEND_PORT || 4500);
  const webPort = Number(process.env.FRONTEND_PORT || 5173);
  let backendProc = null;

  const healthUrl = `http://localhost:${apiPort}/api/health`;
  const alreadyUp = await isHealthOk(healthUrl);

  if (!alreadyUp) {
    const serverEntry = path.join(BACKEND_DIR, "dist", "server.js");
    if (!fs.existsSync(serverEntry)) {
      throw new Error(`Compiled backend missing at ${serverEntry}. Run 'npm run build' in CIVICFLOW-main first.`);
    }
    backendProc = spawn(process.execPath, [serverEntry], {
      cwd: BACKEND_DIR,
      env: {
        ...process.env,
        PORT: String(apiPort),
        JWT_SECRET: process.env.JWT_SECRET || "selenium-e2e-jwt-secret",
        DATABASE_URL: "",
        OPENROUTER_API_KEY: ""
      },
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stderr = "";
    backendProc.stderr.on("data", (d) => { stderr += d.toString(); });

    const deadline = Date.now() + 10000;
    let ready = false;
    while (Date.now() < deadline) {
      if (backendProc.exitCode !== null) {
        throw new Error(`Backend exited early (${backendProc.exitCode}): ${stderr}`);
      }
      if (await isHealthOk(healthUrl)) {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!ready) {
      backendProc.kill("SIGKILL");
      throw new Error(`Timed out waiting for backend at ${healthUrl}`);
    }
  }

  if (!fs.existsSync(path.join(FRONTEND_DIST, "index.html"))) {
    throw new Error(`Frontend build missing at ${FRONTEND_DIST}. Run 'npm run build' in CIVICFLOW-main first.`);
  }

  // Serve built SPA with history fallback for React Router routes
  const webServer = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    let filePath = path.join(FRONTEND_DIST, urlPath === "/" ? "index.html" : urlPath);
    if (!filePath.startsWith(FRONTEND_DIST)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(FRONTEND_DIST, "index.html");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve, reject) => {
    webServer.once("error", reject);
    webServer.listen(webPort, "127.0.0.1", resolve);
  });

  const baseUrl = `http://localhost:${webPort}`;

  return {
    baseUrl,
    apiBaseUrl: `http://localhost:${apiPort}/api`,
    async stop() {
      await new Promise((resolve) => webServer.close(resolve));
      if (backendProc && backendProc.exitCode === null) {
        backendProc.kill("SIGTERM");
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            if (backendProc.exitCode === null) backendProc.kill("SIGKILL");
            resolve();
          }, 2000);
          backendProc.once("exit", () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    }
  };
}
