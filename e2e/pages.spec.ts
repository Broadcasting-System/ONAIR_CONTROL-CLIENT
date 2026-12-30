import { expect, test } from "./fixtures";

/** 모든 화면을 PC·폰 크기로 열어 본다 — 화면 오류, 실패한 요청, 옆으로 넘침 */
// 로그인 전이라 401 이 맞는 요청
const SIGNED_OUT = /^401 GET \/api\/(teacher|recruit)\/me$/;
const PAGES = [
  "/home", "/main", "/time", "/time?tab=schedule", "/time?tab=energy", "/media", "/media?tab=banner", "/files", "/speakers", "/recording",
  "/hall", "/mixer", "/mixer?tab=auto", "/mixer/setup", "/matrix", "/matrix/setup", "/lighting", "/lighting/setup", "/devices", "/logs",
  "/more", "/recruiting", "/requests", "/test-speaker", "/live", "/share", "/teacher", "/recruit", "/recruit/apply", "/recruit/me",
  "/remote", "/welcome", "/login",
];

for (const [name, viewport] of [["PC", { width: 1440, height: 900 }], ["폰", { width: 375, height: 812 }]] as const)
  test.describe(name, () => {
    test.use({ viewport });
    for (const path of PAGES)
      test(path, async ({ page }) => {
        const problems: string[] = [];
        page.on("pageerror", (e) => problems.push(`화면 오류: ${e.message}`));
        page.on("console", (m) => {
          // 끊어 둔 바깥 주소와 HTTP 상태는 아래 response 에서 따로 본다
          if (m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text())) problems.push(`콘솔: ${m.text().slice(0, 300)}`);
        });
        page.on("response", (r) => {
          if (r.status() >= 400) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
        });
        await page.goto(path);
        await page.waitForTimeout(2500);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (wide > 1) problems.push(`옆으로 ${wide}px 넘침`);
        expect([...new Set(problems)].filter((p) => !SIGNED_OUT.test(p))).toEqual([]);
      });
  });
