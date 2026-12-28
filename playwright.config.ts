import { defineConfig } from "@playwright/test";

/** 학교 서버에 닿지 않는 E2E — 서버는 onair-server 의 tools/e2e_server.py (가짜 장비·임시 데이터·바깥 통신 막음).
 *  실행: npm run e2e  (서버 저장소·파이썬 위치는 ONAIR_SERVER_DIR · ONAIR_PYTHON 으로) */
const WEB = 3100;

export default defineConfig({
  testDir: "e2e",
  // 일꾼마다 서버를 따로 띄운다 (e2e/fixtures.ts)
  fullyParallel: true,
  workers: 4,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${WEB}`,
    viewport: { width: 1440, height: 900 },
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run build && npm run start -- -p ${WEB} -H 127.0.0.1`,
    env: { NEXT_PUBLIC_API_BASE_URL: "http://127.0.0.1:8100", NEXT_PUBLIC_WS_URL: "", NEXT_TELEMETRY_DISABLED: "1" },
    url: `http://127.0.0.1:${WEB}/home`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
