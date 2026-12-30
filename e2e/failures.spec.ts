import type { Page, Route } from "@playwright/test";
import { API, expect, server, test, TimePage } from "./fixtures";

/** 서버가 실패로 답하거나 닿지 않을 때 화면이 사실대로 말하는지 */
const DOWN = "서버에 연결하지 못했어요";
const toastOf = (page: Page, text: string | RegExp) => page.getByRole("button").filter({ hasText: /ONAIR ·/ }).filter({ hasText: text });
const fail = (status: number, detail: string) => (r: Route) =>
  r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ detail }) });
const PHONE = { width: 375, height: 812 };

test("리모컨 긴급 정지가 실패하면 정지했다고 하지 않는다", async ({ page }) => {
  await page.route("**/api/speakers/control", fail(409, "방송이나 스피커 매핑이 진행 중입니다."));
  await page.goto("/remote");
  await page.getByRole("button", { name: "전체 긴급 정지" }).click();
  await expect(toastOf(page, "방송이나 스피커 매핑이 진행 중입니다.")).toBeVisible();
  await expect(toastOf(page, "정지했습니다")).toHaveCount(0);
});

test("리모컨 긴급 정지가 송출 화면을 못 끄면 알린다", async ({ page }) => {
  await page.route("**/api/display/clear?channel=3", fail(500, "시험 오류"));
  await page.goto("/remote");
  await page.getByRole("button", { name: "전체 긴급 정지" }).click();
  await expect(toastOf(page, "강당")).toBeVisible();
  await expect(toastOf(page, "정지했습니다")).toHaveCount(0);
});

test("리모컨 긴급 정지가 다 되면 정지했다고 한다", async ({ page }) => {
  await page.goto("/remote");
  await page.getByRole("button", { name: "전체 긴급 정지" }).click();
  await expect(toastOf(page, "정지했습니다")).toBeVisible();
  await expect.poll(async () => (await server.state()).speakers.at(-1)).toEqual([]);
});

test("폰 홈에서 스피커 끄기가 실패하면 알리고 창을 닫지 않는다", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.route("**/api/speakers/control", fail(503, "스피커 장비가 응답하지 않아요"));
  await page.goto("/home");
  await page.getByRole("button", { name: "스피커 모두 끄기" }).click();
  await page.getByRole("button", { name: "끄기", exact: true }).click();
  await expect(toastOf(page, "스피커 장비가 응답하지 않아요")).toBeVisible();
  await expect(page.getByRole("button", { name: "끄기", exact: true })).toBeVisible();
});

test("파일 올리기가 실패하면 올렸다고 하지 않는다", async ({ page }) => {
  await page.route("**/api/files/upload", fail(413, "파일이 너무 커요"));
  await page.goto("/files");
  await page.locator('input[type="file"]').setInputFiles({ name: "공지.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await expect(toastOf(page, "파일이 너무 커요")).toBeVisible();
  await page.waitForTimeout(1500); // 올린 뒤 목록을 다시 읽고 나서 뜨던 알림
  await expect(toastOf(page, "올렸어요")).toHaveCount(0);
});

test("파일 여러 개 중 올라간 것만 센다", async ({ page }) => {
  await page.route("**/api/files/upload", (r) =>
    (r.request().postDataBuffer()?.includes("big.png") ? fail(413, "파일이 너무 커요")(r) : r.fulfill({
      status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ id: "x", type: "image", fileName: "a.png", fileUrl: "/a.png" }),
    })));
  await page.goto("/files");
  await page.locator('input[type="file"]').setInputFiles(["a.png", "big.png", "c.png"].map((name) => ({ name, mimeType: "image/png", buffer: Buffer.from("x") })));
  await expect(toastOf(page, "big.png")).toBeVisible();
  await expect(toastOf(page, "2개 올렸어요")).toBeVisible();
});

const WRONG: [string, RegExp][] = [
  ["/time", /시보가 없어요|울리는 시보 없음/],
  ["/files", /파일이 없어요/],
  ["/media", /파일이 없어요/],
  ["/mixer", /믹서가 없어요/],
  ["/matrix", /매트릭스가 없어요/],
  ["/lighting", /공간이 없어요/],
  ["/logs", /권한이 없어요/],
  ["/requests", /볼 수 있어요/],
  ["/recruiting", /볼 수 있어요/],
  ["/recruit", /모집하지 않아요/],
];
for (const [path, wrong] of WRONG)
  test(`서버가 꺼져 있으면 ${path} 가 그렇다고 말한다`, async ({ page }) => {
    await page.route(/:8100\//, (r) => r.abort());
    await page.goto(path);
    await expect(page.getByText(DOWN).locator("visible=true").first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(wrong).locator("visible=true")).toHaveCount(0);
    // 서버가 돌아오면 새로고침하지 않아도 돌아온다
    await page.unrouteAll();
    await expect(page.getByText(DOWN).locator("visible=true")).toHaveCount(0, { timeout: 15_000 });
  });

test("서버가 꺼져 있으면 폰 홈이 '그룹 없음'·'대기'라고 하지 않는다", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.route(/:8100\//, (r) => r.abort());
  await page.goto("/home");
  await expect(page.getByText("확인 안 됨").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/송출 중인 그룹 없음|오늘 없음|모든 채널 대기/)).toHaveCount(0);
});

test("폰 홈에 붙인 그룹 이름이 보인다", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const named = await fetch(`${API}/api/time/groups/2`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "평상시" }) });
  expect(named.ok).toBeTruthy();
  await page.goto("/home");
  await expect(page.getByText("평상시 송출 중")).toBeVisible();
});

test("소리가 안 나는 PC 시보는 저장되지 않는다", async ({ page }) => {
  const t = new TimePage(page);
  await t.open("월");
  await page.locator('[data-tour="time.bells"]').or(page.locator("main")).getByRole("button", { name: "시보 추가" }).first().click();
  await t.editor().getByRole("textbox").first().fill("빈 시보");
  await page.locator('[data-tour="time.editor.time"]').locator("visible=true").first().click();
  await page.getByRole("button", { name: "확인" }).click();
  await t.save();
  await expect(toastOf(page, "음악을 골라 주세요")).toBeVisible();
  await expect(t.row("빈 시보")).toHaveCount(0);
});

test("장소가 없는 PC 시보는 저장되지 않는다", async ({ page }) => {
  await server.saveElsewhere(1, (days) => {
    for (const b of days.find((d) => d.dayType === "M")!.bells) Object.assign(b, { speakers: [] });
  });
  const t = new TimePage(page);
  await t.open("월");
  await t.group(1);
  await t.day("월");
  await t.pick("1교시 시작");
  await t.editor().getByRole("textbox").first().fill("1교시 시작종");
  await t.save();
  await expect(toastOf(page, "장소를 골라 주세요")).toBeVisible();
});

test("송출 끄기가 실패하면 알린다", async ({ page }) => {
  const shown = await fetch(`${API}/api/display/timer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ durationSec: 600, mode: "down" }) });
  expect(shown.ok).toBeTruthy();
  await page.route("**/api/display/clear*", fail(500, "시험 오류"));
  await page.goto("/media");
  await page.getByRole("button", { name: /송출 끄기|끄기/ }).locator("visible=true").first().click();
  await expect(toastOf(page, "송출을 끄지 못했어요")).toBeVisible();
  await fetch(`${API}/api/display/clear`, { method: "POST" });
});

test.describe("폰에서 글자가 잘리지 않는다", () => {
  test.use({ viewport: PHONE });
  for (const [path, text] of [["/devices", "명단 내보내기"], ["/recording", "00:00:00"]] as const)
    test(`${path} ${text}`, async ({ page }) => {
      await page.goto(path);
      const el = page.getByText(text, { exact: true }).locator("visible=true").first();
      await expect(el).toBeVisible();
      const cut = await el.evaluate((n) => {
        const box = (n.closest("section, button") ?? n.parentElement!).getBoundingClientRect();
        return n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().right > box.right + 1;
      });
      expect(cut).toBe(false);
    });
});
