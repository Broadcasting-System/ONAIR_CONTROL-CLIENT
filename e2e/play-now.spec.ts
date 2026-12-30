import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { API, expect, server, test, TimePage } from "./fixtures";
import type { Page, TestInfo } from "@playwright/test";

// 음원 바로 틀기 — 소리 없는 재생기와 가짜 스피커로. 재생은 음원 길이만큼 실제로 흐른다

const SHOTS = process.env.E2E_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const DAYS = [null, "M", "T", "W", "TH", "F", null] as const;

async function upload(info: TestInfo, name: string, seconds: number) {
  const file = info.outputPath("tone.mp3");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=500:duration=${seconds}`, "-b:a", "32k", file]);
  const form = new FormData();
  form.append("type", "audio");
  form.append("file", new Blob([readFileSync(file)], { type: "audio/mpeg" }), name);
  expect((await fetch(`${API}/api/files/upload`, { method: "POST", body: form })).ok).toBeTruthy();
}

async function loadTracks(page: Page) {
  await page.goto("/files");
  await page.getByRole("button", { name: "시보 음원" }).click();
  await page.getByRole("button", { name: "장비에서 불러오기" }).click();
  await page.getByRole("button", { name: "불러오기", exact: true }).click();
  await expect(page.getByText("4개 불러왔어요")).toBeVisible({ timeout: 20_000 });
}

const bar = (page: Page) => page.getByRole("region", { name: "재생 중인 음원" });
const speakers = async () => ((await server.state()).speakers as unknown[][]).at(-1)?.length ?? 0;
const play = (page: Page) => page.getByRole("button", { name: "재생", exact: true });
const stop = (page: Page) => page.getByRole("button", { name: "멈추기", exact: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("onair.splash.seen", "1");
    sessionStorage.setItem("onair.m.home", "1");
  });
});

test.afterEach(async () => {
  await fetch(`${API}/api/broadcast/play/stop`, { method: "POST" });
  const files = (await (await fetch(`${API}/api/files/`)).json()) as { id: string; type: string; fileName: string }[];
  for (const f of files) if (f.fileName.startsWith("축제")) await fetch(`${API}/api/files/${f.id}?type=audio`, { method: "DELETE" });
});

test("파일 음원을 고른 곳에 틀고, 창을 닫아도 다른 화면에서 멈춘다", async ({ page }, info) => {
  await upload(info, "축제 등장곡.mp3", 40);
  await page.goto("/files");
  await page.getByText("축제 등장곡.mp3").first().click();
  await page.getByRole("button", { name: "스피커로 재생" }).locator("visible=true").click();
  const win = page.getByRole("dialog", { name: "축제 등장곡 재생" });
  await expect(play(win as unknown as Page)).toBeDisabled(); // 켜 둔 스피커가 없으면 고를 때까지
  await win.getByRole("button", { name: "2학년", exact: true }).click();
  await expect(win).toContainText("4곳");
  await expect(win).toContainText("0:40");
  await shot(page, "1-window");
  await play(win as unknown as Page).click();
  await expect(stop(win as unknown as Page)).toBeVisible();
  await expect.poll(speakers).toBeGreaterThan(0);
  await expect(win).toContainText(/0:0[2-9]/, { timeout: 15_000 });
  await shot(page, "2-window-playing");
  await page.keyboard.press("Escape");
  await expect(bar(page)).toContainText("축제 등장곡");
  await expect(bar(page)).toContainText("2학년");
  await shot(page, "3-bar-files");
  await page.goto("/time");
  await expect(bar(page)).toBeVisible();
  await shot(page, "4-bar-time");
  // 바가 떠 있어도 아래쪽 버튼을 누를 수 있다
  const time = new TimePage(page);
  await time.pick("1교시 종료");
  await time.save();
  await stop(page).click();
  await expect(bar(page)).toHaveCount(0);
  expect(await speakers()).toBe(0);
});

test("방송 화면 음원 탭에서 시보 음원을 틀고, 다른 기기에서 멈추면 여기도 멈춘다", async ({ page }, info) => {
  await upload(info, "축제 등장곡.mp3", 40);
  await loadTracks(page);
  await page.goto("/main");
  await page.getByRole("tab", { name: "음원", exact: true }).click();
  await expect(page.getByRole("button", { name: "축제 등장곡", exact: true })).toContainText("0:40");
  await page.getByRole("textbox", { name: "음원 찾기" }).fill("축제");
  await expect(page.getByRole("button", { name: "bell", exact: true })).toHaveCount(0);
  await page.getByRole("textbox", { name: "음원 찾기" }).fill("");
  await shot(page, "5-tab-files");
  await page.getByRole("tab", { name: "시보 음원" }).click();
  await page.getByRole("button", { name: "7교시 음원", exact: true }).click();
  await page.getByRole("button", { name: "1학년", exact: true }).click();
  await shot(page, "6-tab-bells");
  await play(page).click();
  await expect(bar(page)).toContainText("7교시 음원");
  await expect.poll(speakers).toBeGreaterThan(0);
  await shot(page, "7-tab-playing");
  await fetch(`${API}/api/broadcast/play/stop`, { method: "POST" });
  await expect(bar(page)).toHaveCount(0);
  await expect(play(page)).toBeEnabled();
});

test("시보 편집에서 그 시보의 음원과 장소로 바로 튼다", async ({ page }) => {
  await loadTracks(page);
  const time = new TimePage(page);
  await time.open("월");
  await time.group(2);
  await time.pick("1교시 시작");
  await shot(page, "8-editor");
  await time.editor().getByRole("button", { name: "지금 재생" }).click();
  const win = page.getByRole("dialog", { name: "시작종 재생" });
  await expect(win.getByRole("button", { name: "학교 전체" })).toBeVisible();
  await expect(win).toContainText("42곳");
  await shot(page, "9-editor-window");
  await play(win as unknown as Page).click();
  await expect(stop(win as unknown as Page)).toBeVisible();
  // 8초짜리 — 저절로 끝나고 스피커가 꺼진다
  await expect(play(win as unknown as Page)).toBeVisible({ timeout: 25_000 });
  expect(await speakers()).toBe(0);
  // 틀기만 했으니 시간표는 그대로
  expect((await server.bells(2, "M"))[0].deviceTrack).toBe("001");
});

test("종과 겹치면 미리 보이고, 재생 중에도 멈출 때가 보인다", async ({ page }, info) => {
  const at = new Date(Date.now() + 4 * 60_000);
  const day = DAYS[at.getDay()];
  test.skip(!day || at.getDate() !== new Date().getDate(), "평일 낮에만 종이 걸린다");
  const time = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
  await server.saveElsewhere(2, (days) => {
    const bells = days.find((d) => d.dayType === day)!.bells;
    bells.push({ ...bells[0], id: "soon", label: "곧 울릴 종", time });
  });
  await upload(info, "축제 모음.mp3", 600);
  await page.goto("/files");
  await page.getByText("축제 모음.mp3").first().click();
  await page.getByRole("button", { name: "스피커로 재생" }).locator("visible=true").click();
  const win = page.getByRole("dialog", { name: "축제 모음 재생" });
  const line = `${time.replace(/^0/, "")} 종 전에 멈춰요`;
  await expect(win.getByRole("status")).toContainText(line);
  await win.getByRole("button", { name: "학교 전체" }).click();
  await shot(page, "10-bell");
  await play(win as unknown as Page).click();
  await expect(stop(win as unknown as Page)).toBeVisible();
  await expect(win.getByRole("status")).toContainText(line, { timeout: 15_000 });
  await page.keyboard.press("Escape");
  await shot(page, "11-bell-bar");
});

test.describe("폰", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("폰에서도 틀고 멈춘다", async ({ page }, info) => {
    await upload(info, "축제 등장곡.mp3", 40);
    await page.goto("/files");
    await page.getByText("축제 등장곡.mp3").first().click();
    await page.getByRole("button", { name: "스피커로 재생" }).locator("visible=true").click();
    const win = page.getByRole("dialog", { name: "축제 등장곡 재생" });
    await win.getByRole("button", { name: "직접 고르기" }).click();
    await expect(page.getByRole("dialog", { name: "대상 직접 고르기" })).toBeVisible();
    await page.getByRole("button", { name: "완료" }).click();
    await win.getByRole("button", { name: "2학년", exact: true }).click();
    await shot(page, "m1-window");
    await play(win as unknown as Page).click();
    await expect(stop(win as unknown as Page)).toBeVisible();
    await shot(page, "m2-playing");
    await win.getByRole("button", { name: "닫기" }).click();
    await page.goto("/main");
    await expect(bar(page)).toBeVisible();
    await page.getByRole("tab", { name: "음원", exact: true }).click();
    await shot(page, "m3-bar-main");
    await page.goto("/time");
    await expect(bar(page)).toBeVisible();
    await shot(page, "m4-time");
    const box = async (l: ReturnType<typeof bar>) => (await l.boundingBox())!;
    const [b, apply] = [await box(bar(page)), await box(new TimePage(page).apply())];
    expect(b.y + b.height).toBeLessThanOrEqual(apply.y);
    await page.goto("/media");
    await expect(bar(page)).toBeVisible();
    await shot(page, "m5-media");
    await bar(page).getByRole("button", { name: "멈추기" }).click();
    await expect(bar(page)).toHaveCount(0);
    const time = new TimePage(page);
    await time.open("월");
    await time.pick("1교시 시작");
    await expect(time.editor().getByRole("button", { name: "지금 재생" })).toBeVisible();
    await shot(page, "m6-editor");
  });
});
