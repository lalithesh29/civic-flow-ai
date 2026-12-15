import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const APPIUM_PROJECT_DIR = path.resolve(__dirname, "..");
export const CIVICFLOW_ROOT = path.resolve(APPIUM_PROJECT_DIR, "..");
export const DEFAULT_APK_PATH = path.join(
  CIVICFLOW_ROOT,
  "frontend",
  "android",
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk"
);

export function getAndroidOptions() {
  const apkPath = process.env.CIVICFLOW_APK_PATH || DEFAULT_APK_PATH;
  const hasApk = fs.existsSync(apkPath);

  const capabilities = {
    platformName: "Android",
    "appium:automationName": "UiAutomator2",
    "appium:deviceName": process.env.ANDROID_DEVICE_NAME || "Android Emulator",
    "appium:appPackage": "com.civicflow.ai",
    "appium:appActivity": "com.civicflow.ai.MainActivity",
    "appium:autoGrantPermissions": true,
    "appium:noReset": false,
    "appium:newCommandTimeout": 180,
    "appium:ensureWebviewsHavePages": true,
    "appium:nativeWebScreenshot": true,
    "appium:chromedriverAutodownload": true
  };

  if (process.env.ANDROID_UDID) {
    capabilities["appium:udid"] = process.env.ANDROID_UDID;
  }
  if (hasApk) {
    capabilities["appium:app"] = apkPath;
  }

  return {
    hostname: process.env.APPIUM_HOST || "127.0.0.1",
    port: Number(process.env.APPIUM_PORT || 4723),
    path: process.env.APPIUM_BASE_PATH || "/",
    logLevel: "warn",
    capabilities,
    hasApk,
    apkPath
  };
}
