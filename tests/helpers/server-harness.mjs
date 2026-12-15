import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "..", "..");
export const BACKEND_DIR = path.join(ROOT_DIR, "backend");
export const FRONTEND_DIR = path.join(ROOT_DIR, "frontend");

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address();
      const port = typeof address === "object" && address ? address.port : 4599;
      srv.close(() => resolve(port));
    });
  });
}

export async function startTestServer(extraEnv = {}) {
  const port = await getFreePort();
  const serverEntry = path.join(BACKEND_DIR, "dist", "server.js");
  const child = spawn(process.execPath, [serverEntry], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT: String(port),
      JWT_SECRET: "test-civicflow-jwt-secret",
      DATABASE_URL: "",
      OPENROUTER_API_KEY: "",
      ...extraEnv
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
  child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });

  const baseUrl = `http://127.0.0.1:${port}/api`;
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}. stderr: ${stderr}`);
    }
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) {
        return {
          port,
          baseUrl,
          getLogs: () => ({ stdout, stderr }),
          async stop() {
            if (child.exitCode === null) {
              child.kill("SIGTERM");
              await new Promise((resolve) => {
                const timer = setTimeout(() => {
                  if (child.exitCode === null) child.kill("SIGKILL");
                  resolve();
                }, 2000);
                child.once("exit", () => {
                  clearTimeout(timer);
                  resolve();
                });
              });
            }
          }
        };
      }
    } catch {
      // Wait for server socket
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  child.kill("SIGKILL");
  throw new Error(`Timed out waiting for test server on port ${port}. stdout: ${stdout} stderr: ${stderr}`);
}

export async function apiRequest(baseUrl, route, options = {}) {
  const { method = "GET", body, token, headers = {}, rawBody } = options;
  const finalHeaders = { ...headers };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  let fetchBody = rawBody;
  if (body !== undefined && rawBody === undefined) {
    finalHeaders["Content-Type"] = "application/json";
    fetchBody = JSON.stringify(body);
  }

  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: finalHeaders,
    body: fetchBody
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return { status: res.status, headers: res.headers, json, text };
}
