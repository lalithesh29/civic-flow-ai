# CivicFlow AI — Appium Mobile E2E Suite (Node.js)

Standalone Node.js **Appium + WebdriverIO** end-to-end test suite for the CivicFlow Capacitor Android mobile application (`com.civicflow.ai`), kept in its own separate folder with Excel reporting.

## Prerequisites

1. **Build the Android Debug APK** (from `CIVICFLOW-main/frontend`):
   ```powershell
   npm run android:build
   ```
   *(Ensure `frontend/.env.android` points to a backend URL reachable by your emulator/device, e.g. `http://10.0.2.2:4500/api` for Android Emulator.)*
2. **Start the Backend API** on port `4500` (`npm --prefix backend run dev`).
3. **Start an Android Emulator** or connect a physical Android device with USB Debugging enabled (`adb devices` must list it as `device`).

## Install & Run

```powershell
cd appium-mobile-e2e
npm install
```

In Terminal 1, start Appium with WebView Chromedriver auto-download:
```powershell
npm run appium:start
```

In Terminal 2, run the 12-step mobile E2E suite:
```powershell
npm run test:mobile
```

## Outputs

- `reports/CivicFlow_Appium_Mobile_Latest.xlsx` & timestamped `.xlsx` reports
- `screenshots/` PNG captures for native launch, WebView layout, registration, services, assistant, tracking, and device rotation/resume
