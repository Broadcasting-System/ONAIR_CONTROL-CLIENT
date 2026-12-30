import { execFileSync } from "node:child_process";
import { expect, server, test, TimePage } from "./fixtures";
import type { Page } from "@playwright/test";

// 장비 안 시보 음원 — 가짜 장비가 USB 명령을 받으면 저장소가 드라이브처럼 붙었다 떨어진다

const SHOTS = process.env.E2E_SHOTS;
const shot = (page: Page, name: string) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);

const tone = (file: string, seconds: number) => {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=500:duration=${seconds}`, file]);
  return file;
};

const row = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function open(page: Page) {
  await page.goto("/files");
  await page.getByRole("button", { name: "시보 음원" }).click();
}

async function load(page: Page) {
  await open(page);
  await page.getByRole("button", { name: "장비에서 불러오기" }).click();
  await page.getByRole("button", { name: "불러오기", exact: true }).click();
  await expect(page.getByText("4개 불러왔어요")).toBeVisible({ timeout: 20_000 });
}

test("장비에서 불러오면 목록·길이가 보이고 USB 는 꺼진다", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("button", { name: "넣기" })).toHaveCount(0); // 불러오기 전에는 번호가 겹치는지 모른다
  await shot(page, "1-before");
  await page.getByRole("button", { name: "장비에서 불러오기" }).click();
  await shot(page, "2-ask");
  await page.getByRole("button", { name: "불러오기", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "장비" })).toBeVisible();
  await shot(page, "3-working");
  await expect(page.getByText("4개 불러왔어요")).toBeVisible({ timeout: 20_000 });
  await expect(row(page, "077 7교시 음원")).toContainText("1:06");
  await expect(row(page, "001 시작종")).toContainText("시보 10개");
  expect((await server.state()).usbOn).toBe(false);
  await row(page, "077 7교시 음원").click();
  await shot(page, "4-list");
});

test("넣고 바꾸고 지우면 장비 파일이 그대로 바뀐다", async ({ page }, info) => {
  await load(page);
  await page.getByRole("button", { name: "넣기" }).click();
  const dialog = page.getByRole("dialog", { name: "시보 음원 넣기" });
  await dialog.getByTestId("track-file").setInputFiles(tone(info.outputPath("점심 시작.wav"), 4));
  await expect(dialog.getByLabel("번호")).toHaveValue("78");
  await expect(dialog.getByLabel("이름")).toHaveValue("점심 시작");
  await dialog.getByLabel("번호").fill("2");
  await expect(dialog).toContainText("이미 있는 번호예요: 끝종");
  await shot(page, "5-add");
  await dialog.getByLabel("번호").fill("78");
  await dialog.getByRole("button", { name: "넣기" }).click();
  await expect(page.getByText("078 점심 시작 넣었어요")).toBeVisible({ timeout: 20_000 });
  expect((await server.state()).tracks).toContain("078_점심 시작.mp3");

  await row(page, "078 점심 시작").click();
  await page.getByTestId("track-replace").setInputFiles(tone(info.outputPath("새소리.mp3"), 70));
  await page.getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(row(page, "078 점심 시작")).toContainText("1:10", { timeout: 20_000 });

  await page.getByRole("button", { name: "지우기" }).locator("visible=true").click();
  await page.getByRole("dialog").or(page.locator("body")).getByRole("button", { name: "지우기" }).last().click();
  await expect(row(page, "078 점심 시작")).toHaveCount(0, { timeout: 20_000 });
  const s = await server.state();
  expect(s.tracks).toEqual(["001_시작종.mp3", "002_끝종.mp3", "021_2TONE.mp3", "077_7교시 음원.mp3"]);
  expect(s.usbOn).toBe(false);

  await row(page, "001 시작종").click();
  await page.getByRole("button", { name: "지우기" }).locator("visible=true").click();
  await expect(page.getByText(/시보 10개가 쓰고 있어요/)).toBeVisible();
});

test("불러온 음원을 시보에서 고르고 들어 볼 수 있다", async ({ page }) => {
  await load(page);
  const t = new TimePage(page);
  await t.open("월");
  await t.pick("2교시 종료");
  await t.editor().getByRole("combobox", { name: "장비 음원" }).click();
  await expect(page.getByRole("option")).toHaveCount(4);
  await page.getByRole("option", { name: "077 7교시 음원" }).click();
  const audio = page.waitForResponse((r) => r.url().includes("/time/device/tracks/077/audio"));
  await t.editor().getByRole("button", { name: "미리 듣기" }).click();
  expect((await audio).ok()).toBe(true);
  await shot(page, "6-editor");
  await t.save();
  await t.apply().click();
  await expect.poll(async () => (await server.state()).device["1"]?.map((r: { track: number }) => r.track), { timeout: 15_000 }).toContain(77);
});

test("폰에서도 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await load(page);
  await shot(page, "7-phone");
  await row(page, "077 7교시 음원").click();
  await shot(page, "8-phone-detail");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // 상세 창의 맨 아래 버튼이 아래 메뉴에 가리지 않는다
  await page.getByRole("button", { name: "이름 바꾸기" }).locator("visible=true").click();
  await expect(page.getByRole("dialog", { name: "이름 바꾸기" })).toBeVisible();
});
