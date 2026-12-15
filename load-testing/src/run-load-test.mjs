import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateLoadExcelReport } from "./helpers/excel-reporter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOAD_DIR = path.resolve(__dirname, "..");
const PROJECT_ROOT = path.resolve(LOAD_DIR, "..");
const BACKEND_DIR = path.join(PROJECT_ROOT, "backend");
const REPORTS_DIR = path.join(LOAD_DIR, "reports");

function parseArg(name, fallback) {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? Number(found.slice(prefix.length)) : fallback;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarizeLatencies(samples) {
  if (samples.length === 0) {
    return { minMs: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    minMs: Number(sorted[0].toFixed(2)),
    avgMs: Number((sum / sorted.length).toFixed(2)),
    p50Ms: Number(percentile(sorted, 50).toFixed(2)),
    p95Ms: Number(percentile(sorted, 95).toFixed(2)),
    p99Ms: Number(percentile(sorted, 99).toFixed(2)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(2))
  };
}

async function isHealthOk(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureBackend(port) {
  if (await isHealthOk(port)) {
    return { stop: async () => {} };
  }
  const entry = path.join(BACKEND_DIR, "dist", "server.js");
  if (!fs.existsSync(entry)) {
    throw new Error(`Backend build missing at ${entry}. Run 'npm run build' in CIVICFLOW-main first.`);
  }
  const child = spawn(process.execPath, [entry], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT: String(port),
      JWT_SECRET: process.env.JWT_SECRET || "load-test-civicflow-secret",
      DATABASE_URL: "",
      OPENROUTER_API_KEY: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Backend exited early (${child.exitCode})`);
    if (await isHealthOk(port)) {
      return {
        async stop() {
          if (child.exitCode === null) {
            child.kill("SIGTERM");
            await new Promise((resolve) => {
              const t = setTimeout(() => {
                if (child.exitCode === null) child.kill("SIGKILL");
                resolve();
              }, 2000);
              child.once("exit", () => {
                clearTimeout(t);
                resolve();
              });
            });
          }
        }
      };
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill("SIGKILL");
  throw new Error(`Timed out waiting for backend on port ${port}`);
}

function sendHttp(agent, port, { method, path: reqPath, headers = {}, body = null }) {
  return new Promise((resolve) => {
    const startNs = process.hrtime.bigint();
    const payload = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload) {
      reqHeaders["Content-Type"] = "application/json";
      reqHeaders["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: reqPath,
        method,
        agent,
        headers: reqHeaders
      },
      (res) => {
        let bytes = 0;
        res.on("data", (chunk) => {
          bytes += chunk.length;
        });
        res.on("end", () => {
          const ms = Number(process.hrtime.bigint() - startNs) / 1e6;
          resolve({ status: res.statusCode || 0, ms, bytes, ok: (res.statusCode || 0) >= 200 && (res.statusCode || 0) < 400 });
        });
      }
    );

    req.on("error", () => {
      const ms = Number(process.hrtime.bigint() - startNs) / 1e6;
      resolve({ status: 0, ms, bytes: 0, ok: false });
    });

    if (payload) req.write(payload);
    req.end();
  });
}

async function main() {
  const virtualUsers = parseArg("vus", 100);
  const durationSec = parseArg("duration", 60);
  const paceMs = parseArg("pace", 0);
  const port = Number(process.env.BACKEND_PORT || 4500);
  const baseUrl = `http://127.0.0.1:${port}/api`;

  console.log(`Starting CivicFlow backend on port ${port} for Baseline Load Test...`);
  const backend = await ensureBackend(port);
  const agent = new http.Agent({ keepAlive: true, maxSockets: virtualUsers + 50 });

  try {
    // Seed a citizen account once before the 60s window for authenticated routes
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Load Test Citizen",
        email: `load.citizen.${Date.now()}@civicflow.test`,
        password: "LoadTest@123"
      })
    });
    const regJson = await regRes.json();
    const token = regJson.token;
    if (!token) throw new Error("Failed to obtain citizen JWT for load test");

    // Weighted realistic endpoint scenarios
    const scenarios = [
      { label: "GET /api/health", method: "GET", path: "/api/health" },
      { label: "GET /api/services", method: "GET", path: "/api/services" },
      { label: "GET /api/services", method: "GET", path: "/api/services" },
      { label: "POST /api/eligibility", method: "POST", path: "/api/eligibility", body: { age: 62, income: 180000, ownsProperty: true } },
      { label: "POST /api/eligibility", method: "POST", path: "/api/eligibility", body: { age: 28, income: 240000, ownsProperty: false } },
      { label: "POST /api/checklist", method: "POST", path: "/api/checklist", body: { serviceId: "income-certificate" } },
      { label: "POST /api/delay-prediction", method: "POST", path: "/api/delay-prediction", body: { urgency: 65, documentQuality: 85, departmentLoad: 58 } },
      { label: "GET /api/meta", method: "GET", path: "/api/meta" },
      { label: "GET /api/dashboard", method: "GET", path: "/api/dashboard", headers: { Authorization: `Bearer ${token}` } },
      { label: "POST /api/chat", method: "POST", path: "/api/chat", headers: { Authorization: `Bearer ${token}` }, body: { message: "Check income certificate documents", age: 25, income: 150000 } }
    ];

    console.log(`\nRunning Baseline Load Test: ${virtualUsers} concurrent virtual users for ${durationSec}s...`);
    const startTime = Date.now();
    const endTime = startTime + durationSec * 1000;

    const allLatencies = [];
    const endpointMap = new Map();
    const secondBuckets = new Map();
    let successCount = 0;
    let errorCount = 0;
    let totalBytes = 0;

    // Progress logger every 10s
    const progressTimer = setInterval(() => {
      const elapsed = Math.round((Date.now() - startTime) / 1000);
      const sent = successCount + errorCount;
      const rpsNow = elapsed > 0 ? Math.round(sent / elapsed) : 0;
      console.log(`  [${elapsed}s/${durationSec}s] Requests sent: ${sent} | Avg RPS: ${rpsNow} req/sec | Errors: ${errorCount}`);
    }, 10000);

    async function runVirtualUser(vuIndex) {
      let step = vuIndex % scenarios.length;
      while (Date.now() < endTime) {
        const scenario = scenarios[step % scenarios.length];
        step++;
        const res = await sendHttp(agent, port, scenario);

        const sec = Math.min(durationSec, Math.max(1, Math.ceil((Date.now() - startTime) / 1000)));
        allLatencies.push(res.ms);
        totalBytes += res.bytes;
        if (res.ok) successCount++;
        else errorCount++;

        let ep = endpointMap.get(scenario.label);
        if (!ep) {
          ep = { count: 0, success: 0, errors: 0, latencies: [] };
          endpointMap.set(scenario.label, ep);
        }
        ep.count++;
        if (res.ok) ep.success++;
        else ep.errors++;
        ep.latencies.push(res.ms);

        let bucket = secondBuckets.get(sec);
        if (!bucket) {
          bucket = { count: 0, errors: 0, latencies: [] };
          secondBuckets.set(sec, bucket);
        }
        bucket.count++;
        if (!res.ok) bucket.errors++;
        bucket.latencies.push(res.ms);

        if (paceMs > 0) await new Promise((r) => setTimeout(r, paceMs));
      }
    }

    await Promise.all(Array.from({ length: virtualUsers }, (_, i) => runVirtualUser(i)));
    clearInterval(progressTimer);

    const elapsedSec = (Date.now() - startTime) / 1000;
    const totalRequests = successCount + errorCount;
    const overallLatency = summarizeLatencies(allLatencies);
    const rps = Number((totalRequests / elapsedSec).toFixed(2));
    const errorRatePct = totalRequests ? Number(((errorCount / totalRequests) * 100).toFixed(2)) : 0;
    const mbPerSec = Number((totalBytes / (1024 * 1024) / elapsedSec).toFixed(2));

    const perEndpoint = Array.from(endpointMap.entries()).map(([endpoint, stats]) => {
      const l = summarizeLatencies(stats.latencies);
      return {
        endpoint,
        count: stats.count,
        success: stats.success,
        errors: stats.errors,
        rps: Number((stats.count / elapsedSec).toFixed(2)),
        ...l
      };
    });

    const timeSeries = Array.from(secondBuckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([second, b]) => {
        const l = summarizeLatencies(b.latencies);
        return {
          second,
          rps: b.count,
          errors: b.errors,
          avgMs: l.avgMs,
          minMs: l.minMs,
          maxMs: l.maxMs
        };
      });

    const summary = {
      elapsedSec,
      totalRequests,
      successCount,
      errorCount,
      errorRatePct,
      rps,
      mbPerSec,
      ...overallLatency
    };

    const excel = await generateLoadExcelReport({
      summary,
      perEndpoint,
      timeSeries,
      metadata: {
        executedAt: new Date().toISOString(),
        virtualUsers,
        durationSec,
        baseUrl
      },
      reportsDir: REPORTS_DIR
    });

    console.log("\n============================================================");
    console.log("BASELINE LOAD TEST RESULTS");
    console.log("============================================================");
    console.log(`Virtual Users:       ${virtualUsers} concurrent`);
    console.log(`Duration:            ${elapsedSec.toFixed(2)}s`);
    console.log(`Total Requests:      ${totalRequests.toLocaleString()} (${successCount.toLocaleString()} ok, ${errorCount} failed, ${errorRatePct}% error rate)`);
    console.log(`Requests/sec (RPS):  ${rps} req/sec`);
    console.log(`Response Time (ms):  Average: ${summary.avgMs}ms | Min: ${summary.minMs}ms | P95: ${summary.p95Ms}ms | P99: ${summary.p99Ms}ms | Max: ${summary.maxMs}ms`);
    console.log(`Excel Report:        ${excel.latestPath}`);
    console.log("============================================================");
  } finally {
    agent.destroy();
    await backend.stop();
  }
}

main().catch((err) => {
  console.error("Load test failed:", err);
  process.exit(1);
});
