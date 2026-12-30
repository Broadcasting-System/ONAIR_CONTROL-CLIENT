import { spawn } from "node:child_process";
import path from "node:path";
import { test as base, expect, type Page } from "@playwright/test";

/** 화면은 빌드할 때 정한 8100 을 부른다. 시험 일꾼마다 서버를 따로 띄우고, 브라우저 안에서 8100 을 그 포트로 돌린다 */
const WEB_API_PORT = 8100;
const PORT = 8110 + Number(process.env.TEST_PARALLEL_INDEX ?? 0) * 10;
export const API = `http://127.0.0.1:${PORT}`;
const CONTROL = `http://127.0.0.1:${PORT + 1}`;
const SERVER_DIR = path.resolve(process.env.ONAIR_SERVER_DIR ?? "../onair-server");
const PYTHON = path.resolve(SERVER_DIR, process.env.ONAIR_PYTHON ?? "venv/bin/python");

async function startServer() {
  const up = () => fetch(`${API}/api/time/active`).then((r) => r.ok, () => false);
  if (await up()) throw new Error(`${PORT} 포트를 이미 누가 쓰고 있어요`);
  const child = spawn(PYTHON, ["tools/e2e_server.py", "--port", String(PORT)], { cwd: SERVER_DIR, stdio: ["ignore", "ignore", "pipe"] });
  let log = "";
  child.stderr.on("data", (d) => (log = (log + d).slice(-4000)));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    if (await up()) return child;
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error("E2E 서버가 켜지지 않았어요\n" + log);
}

export interface Row {
  id: string;
  label: string;
  time: string;
  ringBy?: "pc" | "device";
  deviceGroup?: number;
  deviceTrack?: string;
}
type Day = "M" | "T" | "W" | "TH" | "F" | "P";

const LOCAL = new Set(["127.0.0.1", "localhost"]);

/** 화면이 이 컴퓨터 밖으로 부르는 요청은 모두 끊는다 (서버 쪽은 e2e_server.py 가 막는다) */
export async function blockOutside(page: Page) {
  await page.route(
    (url) => url.protocol.startsWith("http") && !LOCAL.has(url.hostname),
    (route) => route.abort(),
  );
}

export const test = base.extend<{ server: typeof server }, { onair: void }>({
  onair: [
    async ({}, run) => {
      const child = await startServer();
      await run();
      child.kill();
      await new Promise((r) => (child.exitCode !== null ? r(null) : child.once("exit", r)));
    },
    { scope: "worker", auto: true, timeout: 60_000 },
  ],
  launchOptions: [
    async ({}, run) => run({ args: [`--host-resolver-rules=MAP 127.0.0.1:${WEB_API_PORT} 127.0.0.1:${PORT}`] }),
    { scope: "worker" },
  ],
  server: [
    async ({ onair }, run) => {
      void onair;
      await server.reset();
      await run(server);
    },
    { auto: true },
  ],
  page: async ({ page }, run) => {
    await blockOutside(page);
    await run(page);
  },
});

const post = (path: string, body: object = {}) => fetch(CONTROL + path, { method: "POST", body: JSON.stringify(body) });

export const server = {
  reset: () => post("/reset"),
  /** 가짜 시보 장비 — delay: 표를 받는 데 걸리는 초, fail: 응답 없이 끊기 */
  device: (o: { delay?: number; fail?: boolean }) => post("/device", o),
  state: async () => (await fetch(CONTROL)).json(),
  bells: async (group: number, day: Day): Promise<Row[]> => {
    const s = await server.state();
    return s.timetable[group].schedules.find((d: { dayType: string }) => d.dayType === day)?.bells ?? [];
  },
  /** 다른 기기에서 저장한 것처럼 — 서버 시간표를 읽어 고쳐 보낸다 */
  saveElsewhere: async (group: number, edit: (days: { dayType: Day; bells: Row[] }[]) => void) => {
    const all = (await (await fetch(`${API}/api/time`)).json()).data;
    const schedule = all[group].schedules.filter((d: { dayType: string }) => d.dayType !== "P");
    edit(schedule);
    const r = await fetch(`${API}/api/time`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: group, isSpecialOnly: false, schedule, activate: false }),
    });
    expect(r.ok).toBeTruthy();
  },
};

/** 시보 화면 조작 */
export class TimePage {
  constructor(readonly page: Page) {}
  editor = () => this.page.locator('[data-tour="time.editor"]:visible');
  apply = () => this.page.getByRole("button", { name: /^적용하기/ }).locator("visible=true");
  row = (label: string) => this.page.locator('[data-tour="time.bells"] button').filter({ hasText: label });

  async open(day = "월") {
    await this.page.goto("/time");
    await expect(this.apply()).toBeEnabled();
    await this.day(day);
  }
  async day(name: string) {
    await this.page.locator('[data-tour="time.days"]').getByRole("button", { name, exact: false }).first().click();
  }
  group = (n: number) =>
    this.page.locator('[data-tour="time.group-tabs"]').getByRole("button", { name: new RegExp(`GROUP ${n}`) }).click();
  async pick(label: string) {
    await this.row(label).click();
    await expect(this.editor().getByRole("textbox").first()).toHaveValue(label);
  }
  rename = (label: string) => this.editor().getByRole("textbox").first().fill(label);
  track = () => this.editor().getByRole("combobox", { name: "장비 음원" });
  async pickTrack(name: string) {
    await this.track().click();
    await this.page.getByRole("option", { name }).click();
  }
  save = () => this.editor().getByRole("button", { name: /^(저장|추가)/ }).click();
  async more(item: "복사해 두기" | "붙여넣기") {
    await this.page.getByRole("button", { name: "더 보기" }).click();
    await this.page.getByRole("button", { name: item }).click();
  }
}

export { expect };
