import { expect, server, test, TimePage } from "./fixtures";

// 2026-12-28 '저장하거나 붙여넣을 때 다 PC 로 바뀐다' 제보에서 나온 시험

test("적용하는 동안 고친 시보가 사라지지 않는다", async ({ page }) => {
  await server.device({ delay: 4 });
  const t = new TimePage(page);
  await t.open("월");
  await t.pick("1교시 시작");
  await t.rename("1교시 시작종");
  await t.save();
  await t.apply().click();

  // 장비로 보내는 동안은 잠긴다 — 예전에는 그사이 고친 시보가 끝나면서 서버 값으로 되돌아갔다
  await expect(t.row("2교시 시작").click({ timeout: 1500 })).rejects.toThrow();
  await expect(t.apply()).toBeEnabled({ timeout: 15_000 });
  expect((await server.bells(2, "M")).map((b) => b.label)).toContain("1교시 시작종");

  await t.pick("2교시 시작");
  await t.rename("2교시 시작종");
  await t.save();
  await expect(t.row("2교시 시작종")).toContainText("바뀜");
});

test("오래 열어 둔 화면이 다른 기기에서 바꾼 시보를 되돌리지 않는다", async ({ page }) => {
  const t = new TimePage(page);
  await t.open("월");
  await t.pick("1교시 시작");
  await t.editor().getByRole("textbox").first().fill("1교시 시작종");
  await t.save();
  await server.saveElsewhere(2, (days) => {
    for (const b of days.find((d) => d.dayType === "F")!.bells) b.deviceTrack = "031";
  });
  await t.apply().click();
  await page.waitForTimeout(4000);
  expect((await server.bells(2, "F")).map((b) => b.deviceTrack)).toEqual(["031", "031", "031", "031"]);
});

test("장비 종이 PC 로 바뀌는 적용은 먼저 물어본다", async ({ page }) => {
  const t = new TimePage(page);
  await t.open("금");
  await t.group(1);
  await t.day("금");
  await t.more("복사해 두기");
  await t.group(2);
  await t.day("금");
  await t.more("붙여넣기");
  await t.apply().click();
  const ask = page.getByRole("dialog");
  await expect(ask).toContainText("4개");
  await expect(ask).toContainText("PC");
  await ask.getByRole("button", { name: "취소" }).click();
  expect((await server.bells(2, "F")).every((b) => b.ringBy === "device")).toBe(true);
  await t.apply().click();
  await ask.getByRole("button", { name: /PC로/ }).click();
  await expect.poll(async () => (await server.bells(2, "F")).filter((b) => b.ringBy === "device").length).toBe(0);
});

test("시보 편집에는 PC 가 없고, 예전 PC 시보는 고쳐 저장할 때만 장비로 바뀐다", async ({ page }) => {
  const t = new TimePage(page);
  await t.open("월");
  await t.group(1);
  await t.day("월");
  await t.pick("1교시 종료");
  await expect(t.editor().getByText("PC", { exact: true })).toHaveCount(0);
  await expect(t.row("1교시 종료")).not.toContainText("바뀜"); // 열어 보기만 하면 그대로
  // 이름이 똑같은 장비 음원이 없으면 어림으로 고르지 않는다 — 종료 종이 시작종으로 저장된 적이 있다
  await expect(t.track()).toHaveText(/^음원 고르기/, { useInnerText: true });
  await t.editor().getByRole("radio", { name: "학교전체" }).click();
  await t.save();
  await expect(page.getByText("음원을 골라 주세요")).toBeVisible();
  await expect(t.row("1교시 종료")).not.toContainText("바뀜");
  await t.pickTrack("002 끝종");
  await t.save();
  await expect(t.row("1교시 종료")).toContainText("학교전체");
  await expect(t.row("1교시 종료")).toContainText("바뀜");
});

test("새 시보는 장비로 저장된다", async ({ page }) => {
  const t = new TimePage(page);
  await t.open("월");
  await page.locator("main").getByRole("button", { name: "시보 추가" }).first().click();
  await t.rename("청소 시작");
  await page.locator('[data-tour="time.editor.time"]').locator("visible=true").first().click();
  await page.getByRole("button", { name: "확인" }).click();
  await t.pickTrack("001 시작종");
  await t.editor().getByRole("radio", { name: "방송실" }).click();
  await t.save();
  await t.apply().click();
  await expect
    .poll(async () => (await server.bells(2, "M")).filter((b) => b.label === "청소 시작").map((b) => [b.ringBy, b.deviceGroup, b.deviceTrack]), { timeout: 15_000 })
    .toEqual([["device", 9, "001"]]);
});

test("같은 요일의 다른 시보를 두 곳에서 고치면 둘 다 남는다", async ({ page }) => {
  const t = new TimePage(page);
  await t.open("월");
  await t.pick("1교시 시작");
  await t.editor().getByRole("textbox").first().fill("1교시 시작종");
  await t.save();
  await server.saveElsewhere(2, (days) => {
    days.find((d) => d.dayType === "M")!.bells.find((b) => b.label === "2교시 종료")!.deviceTrack = "031";
  });
  await expect(t.apply()).toBeEnabled();
  await page.waitForTimeout(5000); // 화면이 다른 기기의 변경을 알아채는 간격(4초)
  await t.apply().click();
  await expect.poll(async () => (await server.bells(2, "M")).map((b) => [b.label, b.deviceTrack])).toEqual([
    ["1교시 시작종", "001"],
    ["1교시 종료", "002"],
    ["2교시 시작", "001"],
    ["2교시 종료", "031"],
  ]);
});

test("같은 시보를 두 곳에서 고치면 알려 준다", async ({ page }) => {
  const t = new TimePage(page);
  await t.open("월");
  await t.pick("1교시 시작");
  await t.editor().getByRole("textbox").first().fill("내가 고친 이름");
  await t.save();
  await server.saveElsewhere(2, (days) => {
    days.find((d) => d.dayType === "M")!.bells[0].label = "남이 고친 이름";
  });
  await expect(page.getByText("다른 곳에서도 바꿨어요")).toBeVisible();
  await expect(t.row("내가 고친 이름")).toContainText("바뀜");
});

test("장비에 못 보내면 화면이 알려 준다", async ({ page }) => {
  await server.device({ fail: true });
  const t = new TimePage(page);
  await t.open("월");
  await t.apply().click();
  await expect(page.getByText("장비에 보내지 못했어요").first()).toBeVisible({ timeout: 20_000 });
});
