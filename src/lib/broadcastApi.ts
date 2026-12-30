import { failure, post, request, upload } from "@/lib/http";
import { getApiBase } from "@/lib/apiBase";

/** GET /api/tts/voices — "gtts"(기본) + Google 목소리 */
export interface TtsVoice {
  id: string;
  label: string;
  gender: string | null;
  tier: string | null;
  provider: "gtts" | "google" | string;
}

export interface TtsVoices {
  voices: TtsVoice[];
  googleReady: boolean;
  defaultVoice: string;
  speakingRate: number;
}

export interface MicEffect {
  id: string;
  label: string;
}

/** GET /api/broadcast/mic/options */
export interface MicOptions {
  effects: MicEffect[];
  effectDefault: string;
  chimeDefault: boolean;
  live: { maxSeconds: number; idleSeconds: number; sampleRateMin: number; sampleRateMax: number };
  clip: { maxSeconds: number; maxBytes: number; types: string[] };
}

/** GET /api/broadcast/live/status */
export interface LiveStatus {
  active: boolean;
  by: string | null;
  targets: string[];
  startedAt: string | null;
  effect: string | null;
  elapsed?: number;
  maxSeconds: number;
}

/** GET /api/broadcast/bell-guard — 종이 최우선 (서버 docs/bell.md) */
export interface BellGuardStatus {
  bell: { time: string; label: string; at: number; jobAt: number } | null;
  /** 지금 보내면 낼 수 있는 소리 길이(초, 시작·끝 음원 포함). 걸린 종이 없으면 null */
  playSeconds: number | null;
  chimeSeconds: number;
  playBlocked: boolean;
  micSeconds: number;
  micMinSeconds: number;
  micBlocked: boolean;
  maxSeconds: number;
  warnSeconds: number;
  cutLeadSeconds: number;
  now: number | null;
}

/** 스피커로 나가는 음원 하나 */
export interface PlayingNow {
  id: string;
  title: string;
  /** 올린 음원 파일 이름 또는 시보 음원 'device:077' */
  source: string;
  targets: string[];
  by: string;
  state: "preparing" | "playing";
  seconds: number | null;
  elapsed: number;
  /** 다 나가기 전에 종 때문에 멈출 자리(초) */
  cut: { bell: string; seconds: number } | null;
}

/** GET /api/broadcast/play */
export interface PlayStatus {
  playing: PlayingNow | null;
  last: { id: string; title: string; ok: boolean; reason: "end" | "stop" | "bell" | "shutdown"; message: string | null; bell: string | null; at: number } | null;
}

export const RATE_MIN = 0.8;
export const RATE_MAX = 1.3;
export const TTS_MAX_CHARS = 500;

/** 1 → "1.0", 1.05 → "1.05", 0.9 → "0.9" */
export function fmtRate(rate: number): string {
  return rate.toFixed(2).replace(/0$/, "");
}

/** 목소리 카드 글자 — 큰 줄(여자 A)과 작은 줄(Neural2) */
export function voiceCardText(v: TtsVoice): { title: string; tier: string } {
  if (v.provider !== "google") return { title: v.label || "기본", tier: "gTTS" };
  const tier = v.tier ?? "";
  const rest = v.id.split("-").slice(2).join("-"); // ko-KR-Neural2-A → Neural2-A
  const variant = tier && rest.startsWith(tier) ? rest.slice(tier.length).replace(/^-/, "") : rest;
  const title = [v.gender, variant].filter(Boolean).join(" ") || v.label;
  return { title, tier };
}

export const broadcastApi = {
  voices: () => request<TtsVoices>("/tts/voices"),
  micOptions: () => request<MicOptions>("/broadcast/mic/options"),
  liveStatus: () => request<LiveStatus>("/broadcast/live/status"),
  bellGuard: () => request<BellGuardStatus>("/broadcast/bell-guard"),

  playStatus: () => request<PlayStatus>("/broadcast/play"),
  /** 음원을 고른 곳에 바로 — 시작하면 바로 답이 온다. 다음 종 전에 서버가 멈춘다 */
  play: (source: string, targets: string[]) => post<PlayStatus>("/broadcast/play", { source, targets }),
  stopPlay: () => post<PlayStatus>("/broadcast/play/stop"),

  /** 목소리 미리 듣기 — 교실 스피커는 켜지 않는다. audio/mpeg 와 기본 음성으로 대신했는지 */
  async preview(voice: string, rate: number, signal?: AbortSignal): Promise<{ blob: Blob; fallback: boolean }> {
    const res = await fetch(`${getApiBase()}/tts/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice, rate }),
      signal,
    });
    if (!res.ok) throw await failure(res);
    return { blob: await res.blob(), fallback: res.headers.get("X-TTS-Fallback") === "1" };
  },

  /** 녹음 후 방송 — 효과를 입혀 교실 스피커로. 소리가 끝나야 답이 온다 */
  clip: (file: Blob, filename: string, targets: string[], effect: string, chime: boolean) => {
    const form = new FormData();
    form.append("file", file, filename);
    form.append("targets", JSON.stringify(targets));
    form.append("effect", effect);
    form.append("chime", chime ? "true" : "false");
    return upload<{ success: boolean; message: string; seconds: number }>("/broadcast/clip", form);
  },
};
