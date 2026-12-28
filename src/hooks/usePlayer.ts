import { useCallback } from "react";
import { toast } from "@/components/common/Toast";
import { getApiBase } from "@/lib/apiBase";
import { failure, HttpError } from "@/lib/http";
import { SERVER_DOWN } from "@/lib/serverDown";

type PlayerBody = {
  action: "play" | "pause" | "toggle" | "seek" | "volume" | "fit" | "loop";
  position?: number;
  volume?: number;
  muted?: boolean;
  fit?: "contain" | "cover";
  loop?: boolean;
};

const chQs = (channel: number) => (channel > 1 ? `?channel=${channel}` : "");

/** 재생·슬라이드·글자 조작 — 안 먹었으면 알린다 (누른 사람은 화면이 바뀐 줄 안다) */
async function send(path: string, body: object, channel: number) {
  try {
    const res = await fetch(`${getApiBase()}/display/${path}${chQs(channel)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw await failure(res);
    return await res.json().catch(() => null);
  } catch (e) {
    toast.error(e instanceof HttpError ? e.message : SERVER_DOWN);
    return null;
  }
}
const sendPlayer = (body: PlayerBody, channel: number) => send("player", body, channel);

/** 일반 display 영상 재생 제어 (서버 권위적, WS로 display·control 동기화). channel 대상. */
export function usePlayer(channel: number = 1) {
  const play = useCallback(() => sendPlayer({ action: "play" }, channel), [channel]);
  const pause = useCallback(() => sendPlayer({ action: "pause" }, channel), [channel]);
  const toggle = useCallback(() => sendPlayer({ action: "toggle" }, channel), [channel]);
  const seek = useCallback(
    (position: number) => sendPlayer({ action: "seek", position }, channel),
    [channel],
  );
  const setVolume = useCallback(
    (volume: number) => sendPlayer({ action: "volume", volume }, channel),
    [channel],
  );
  const setMuted = useCallback(
    (muted: boolean) => sendPlayer({ action: "volume", muted }, channel),
    [channel],
  );
  const setFit = useCallback(
    (fit: "contain" | "cover") => sendPlayer({ action: "fit", fit }, channel),
    [channel],
  );
  const setLoop = useCallback(
    (loop: boolean) => sendPlayer({ action: "loop", loop }, channel),
    [channel],
  );
  const setSlide = useCallback((index: number) => send("slide", { index }, channel), [channel]);
  const setOverlay = useCallback(
    (patch: {
      text?: string;
      size?: number;
      color?: string;
      position?: "top" | "center" | "bottom";
      visible?: boolean;
    }) => send("overlay", patch, channel),
    [channel],
  );
  return { play, pause, toggle, seek, setVolume, setMuted, setFit, setLoop, setSlide, setOverlay };
}
