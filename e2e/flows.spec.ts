import type { Page } from "@playwright/test";
import { API, expect, server, test } from "./fixtures";

/** 자주 쓰는 기능이 끝까지 되는지 — 가짜 장비에 실제로 도착한 것까지 본다 */
const toastOf = (page: Page, text: string | RegExp) => page.getByRole("button").filter({ hasText: /ONAIR ·/ }).filter({ hasText: text });
const get = async (path: string) => (await fetch(`${API}/api${path}`)).json();
const lastSpeakers = async () => (await server.state()).speakers.at(-1);

test("메인에서 반 스피커를 켜고 끈다", async ({ page }) => {
  await page.goto("/main");
  const card = page.locator('[data-tour="main.speaker-list"]').getByText("1-1", { exact: true });
  await card.click();
  await expect.poll(async () => (await get("/speakers/status")).active_devices).toEqual(["1-1"]);
  await card.click();
  await expect.poll(async () => (await get("/speakers/status")).active_devices).toEqual([]);
  expect(await lastSpeakers()).toEqual([]);
});

test("빠르게 여러 반을 눌러도 다 켜진다", async ({ page }) => {
  await page.goto("/main");
  const list = page.locator('[data-tour="main.speaker-list"]');
  for (const n of ["1-1", "1-2", "1-3", "1-4"]) await list.getByText(n, { exact: true }).click();
  await expect.poll(async () => (await get("/speakers/status")).active_devices.sort()).toEqual(["1-1", "1-2", "1-3", "1-4"]);
  for (const n of ["1-1", "1-2", "1-3", "1-4"]) await list.getByText(n, { exact: true }).click();
  await expect.poll(async () => (await get("/speakers/status")).active_devices).toEqual([]);
});

test("현수막을 띄우고 끈다", async ({ page }) => {
  await page.goto("/media?tab=banner");
  await page.getByPlaceholder("2025학년도 2학기 동계캠프").fill("시험 현수막");
  await page.locator('[data-tour="banner.send"]').locator("visible=true").click();
  await expect.poll(async () => (await get("/banner/state")).payload?.mainText).toBe("시험 현수막");
  await page.getByRole("button", { name: "현수막 끄기" }).locator("visible=true").click();
  await expect.poll(async () => (await get("/banner/state")).scene).toBe("blank");
});

test("파일을 올리고 이름을 바꾸고 지운다", async ({ page }) => {
  await page.goto("/files");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "행사 공지.png", mimeType: "image/png", buffer: png });
  await expect(toastOf(page, "1개 올렸어요")).toBeVisible();
  await page.getByText("행사 공지").first().click();
  await page.locator('[data-tour="files.menu.rename"]').locator("visible=true").click();
  const ask = page.locator("div.fixed").filter({ has: page.getByRole("heading", { name: "이름 바꾸기" }) });
  await ask.getByRole("textbox").fill("졸업식 공지");
  await ask.getByRole("button").last().click();
  await expect(page.getByText("졸업식 공지").first()).toBeVisible();
  await page.locator('[data-tour="files.menu.delete"]').locator("visible=true").click();
  await page.getByRole("button", { name: /^(지우기|삭제)/ }).last().click();
  await expect(page.getByText("졸업식 공지")).toHaveCount(0);
});

test("특별 시간표를 켜자마자 꺼도 꺼진다", async ({ page }) => {
  const bell = { id: "p1", label: "예비종", time: "08:05", audioFile: "none", speakers: [], volume: 100, ringBy: "device", deviceGroup: 7, deviceTrack: "001" };
  const r = await fetch(`${API}/api/time`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ groupId: 2, isSpecialOnly: true, activate: false, schedule: [{ dayType: "P", bells: [bell] }] }),
  });
  expect(r.ok).toBeTruthy();
  await page.goto("/time");
  const sw = page.getByRole("switch", { name: "특별 시간표로 울리기" }).locator("visible=true");
  await sw.click();
  await sw.click(); // 잠긴 동안은 기다렸다가 누른다
  await expect.poll(async () => (await get("/time/active")).special).toBe(false);
  expect((await server.state()).links.length).toBe(2); // 장비에도 켜기·끄기가 한 번씩
});

test("TTS 방송은 고른 곳만 켜고 끝나면 되돌린다", async ({ page }) => {
  await page.goto("/main");
  await page.locator('[data-tour="main.tts-input"]').fill("시험 방송입니다");
  await page.getByRole("button", { name: "학교 전체" }).first().click();
  await page.locator('[data-tour="main.tts-send"]').click();
  await expect(toastOf(page, /송출/)).toBeVisible({ timeout: 30_000 });
  expect(await lastSpeakers()).toEqual([]);
});
