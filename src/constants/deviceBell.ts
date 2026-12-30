/** L&B DMC-1000C 장비 시보 — 장비가 스스로 울리는 그룹·음원. 목록은 서버가 정한다 (그룹 config/lnb_timer.json, 음원은 파일 화면 [시보 음원]) (GET /api/time/device) */

import type { Bell } from "@/types/time";

export interface DeviceGroup {
  /** 장비 GROUP SET 버튼 순서 */
  no: number;
  name: string;
  /** 장비가 못 울릴 때 PC 가 대신 켤 스피커. 모르면 빈 목록 */
  speakers?: string[];
}

export interface DeviceTrack {
  /** 장비 USB 파일 번호 '001' */
  no: string;
  name: string;
  /** 서버에 사본이 있어 들어 볼 수 있나 — 장비가 못 울리면 PC 가 이 사본을 튼다 */
  audio?: boolean;
}

/** 파일 화면 [시보 음원]의 음원 하나 */
export interface ManagedTrack extends DeviceTrack {
  size: number | null;
  /** 길이(초). 아직 소리를 안 받았으면 null */
  seconds: number | null;
  audio: boolean;
  /** 이 음원을 쓰는 시보 수 */
  uses: number;
}

/** GET /api/time/device/tracks */
export interface DeviceTracksInfo {
  /** 이 서버에서 장비 음원을 바꿀 수 있나 */
  editable: boolean;
  /** 장비에서 마지막으로 읽은 시각(ms). 한 번도 안 읽었으면 null */
  syncedAt: number | null;
  tracks: ManagedTrack[];
  /** 시보가 쓰는데 장비에는 없는 음원 */
  missing: { no: string; name: string; uses: number }[];
  job: { kind: "import" | "add" | "replace" | "rename" | "delete"; label: string; step: "connect" | "copy" | "write" | "close"; done: number; total: number } | null;
  last: { kind: string; ok: boolean; message: string; at: number } | null;
  /** 장비 USB 를 못 꺼서 PC 가 대신 울리는 중 */
  usbStuck: boolean;
}

/** 적용하기·특별 모드 스위치 뒤 장비 전송 결과 (POST /api/time 응답의 device) */
export interface DeviceSyncResult {
  status: "sent" | "failed" | "disabled" | "deferred";
  ok: boolean;
  message: string;
  /** 서버 시각(ms) */
  at: number;
  kind?: "tables" | "link";
  rows?: number | null;
  deferAt?: number;
  error?: string;
}

export interface DeviceBellInfo {
  /** LNB_TIMER_ENABLED — 꺼져 있으면 장비 줄은 PC 로 울린다 */
  enabled: boolean;
  groups: DeviceGroup[];
  tracks: DeviceTrack[];
  last: DeviceSyncResult | null;
  /** 장비가 들고 있는 줄 수 (모르면 null) */
  rows: number | null;
  link: "on" | "special" | null;
  pending: { at: number } | null;
}

export const DEFAULT_DEVICE_GROUP = 7;

export const deviceGroupName = (groups: DeviceGroup[], no?: number) =>
  groups.find((g) => g.no === no)?.name ?? (no != null ? `그룹 ${no}` : "그룹 없음");

type Ringing = Pick<Bell, "audioFile" | "speakers" | "deviceGroup" | "deviceTrack">;

/** 장비가 못 울릴 때 PC 가 대신 울릴 수 있나 — 음원 사본·장소 스피커, 없으면 시보에 남아 있는 값 (서버 DeviceBellService.backup 과 같다) */
export const hasPcBackup = (b: Ringing, info: DeviceBellInfo) => {
  if (!info.groups.length) return true; // 아직 못 받았다
  const sound = info.tracks.find((t) => t.no === b.deviceTrack)?.audio || (!!b.audioFile && b.audioFile !== "none");
  const place = info.groups.find((g) => g.no === b.deviceGroup)?.speakers?.length || b.speakers?.length;
  return !!sound && !!place;
};

/** 예전 PC 시보를 열었을 때 미리 골라 둘 장비 음원·장소 — 이름과 스피커가 똑같은 것이 하나일 때만. 어림으로 고르지 않는다 */
export function deviceMatch(b: Pick<Bell, "speakers">, audioName: string | undefined, info: DeviceBellInfo) {
  const plain = (s: string) => s.normalize("NFC").replace(/\.[^.]+$/, "").replace(/^\d+[_ .-]*/, "").replace(/\s/g, "");
  const want = audioName ? plain(audioName) : "";
  const tracks = want ? info.tracks.filter((t) => plain(t.name) === want) : [];
  const set = new Set(b.speakers);
  const groups = info.groups.filter((g) => g.speakers?.length && g.speakers.length === set.size && g.speakers.every((s) => set.has(s)));
  return { track: tracks.length === 1 ? tracks[0].no : "", group: groups.length === 1 ? groups[0].no : undefined };
}
