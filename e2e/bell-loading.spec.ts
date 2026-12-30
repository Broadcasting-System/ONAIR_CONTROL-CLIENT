import type { Page } from "@playwright/test";
import { expect, server, test, TimePage } from "./fixtures";

// 기다리는 동안 어두운 막과 로고 고리, 새 시보의 시간 휠은 지금 시각부터

const SHOTS = process.env.E2E_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const veil = (page: Page, name: string) => page.getByRole("status", { name });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("onair.splash.seen", "1");
    sessionStorage.setItem("onair.m.home", "1");
  });
});

/** 시간표 응답을 붙잡아 둔다 */
async function holdTimetable(page: Page) {
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route(/\/api\/time\/?$/, async (route) => {
    if (route.request().method() === "GET") await gate;
    await route.continue();
  });
  return () => release();
}

for (const [name, size] of [["pc", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) {
  test(`불러오는 동안 로고가 돌고 시보가 없다고 하지 않는다 (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const release = await holdTimetable(page);
    await page.goto("/time");
    await expect(veil(page, "불러오는 중")).toBeVisible();
    await expect(veil(page, "불러오는 중").locator("svg")).toBeInViewport();
    await expect(page.getByText("이 요일은 시보가 없어요").locator("visible=true")).toHaveCount(0);
    await expect(page.getByText("오늘 남은 시보 없음").locator("visible=true")).toHaveCount(0);
    await shot(page, `1-load-${name}`);
    release();
    await expect(veil(page, "불러오는 중")).toHaveCount(0);
    await expect(new TimePage(page).apply()).toBeEnabled();
  });

  test(`적용하는 동안 로고가 돈다 (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await server.device({ delay: 3 });
    const t = new TimePage(page);
    await t.open("월");
    await t.row("1교시 시작").click();
    await t.rename("1교시 시작종");
    await t.save();
    await t.apply().click();
    await expect(veil(page, "보내는 중")).toBeVisible();
    await expect(veil(page, "보내는 중").locator("svg")).toBeInViewport();
    await shot(page, `2-apply-${name}`);
    await expect(veil(page, "보내는 중")).toHaveCount(0, { timeout: 15_000 });
    await expect(t.row("1교시 시작종")).toBeVisible();
  });
}

test("시보를 추가할 때 시간 휠이 지금 시각에서 시작한다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-28T14:37:20+09:00"));
  const t = new TimePage(page);
  await t.open("월");
  await page.getByRole("button", { name: "시보 추가" }).click();
  const time = t.editor().locator('[data-tour="time.editor.time"]');
  await time.click();
  await expect(page.getByRole("option", { name: "14", exact: true }).first()).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("option", { name: "37", exact: true })).toHaveAttribute("aria-selected", "true");
  await shot(page, "3-now");
  await page.getByRole("button", { name: "확인" }).click();
  await expect(time).toContainText("14:37");
  // 이미 시간이 있는 시보는 그 시간에서
  await t.pick("1교시 시작");
  const kept = (await time.innerText()).trim();
  await time.click();
  await page.getByRole("button", { name: "확인" }).click();
  await expect(time).toContainText(kept);
});
