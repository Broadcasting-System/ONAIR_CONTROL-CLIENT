import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { toast } from "@/components/common/Toast";
import { broadcastApi, type PlayingNow, type PlayStatus } from "@/lib/broadcastApi";
import { useBellGuard } from "./useBellGuard";

const KEY = ["broadcast", "play"] as const;

/** 스피커로 틀 음원 — 올린 음원 주소나 시보 음원 'device:077' */
export interface PlayItem {
  source: string;
  title: string;
  /** 길이를 재고 이 기기에서 들어 볼 주소 */
  audioUrl: string;
  seconds?: number | null;
  /** 처음 골라 둘 곳. 없으면 지금 켜 둔 스피커 */
  targets?: string[];
}

/** 음원 재생 창 — 어느 화면에서든 연다 */
export const usePlayWindow = create<{ item: PlayItem | null; open: (item: PlayItem) => void; close: () => void }>((set) => ({
  item: null,
  open: (item) => set({ item }),
  close: () => set({ item: null }),
}));

export const deviceSource = (no: string) => `device:${no}`;

/** 서버가 주는 source 와 맞춰 본다 — 올린 음원은 파일 이름만 (기기마다 주소 앞부분이 다르다) */
export const sameSource = (playing: PlayingNow | null, ref?: string) => {
  if (!playing || !ref) return false;
  if (ref.startsWith("device:")) return playing.source === ref;
  const name = ref.split("?")[0].split("/").pop() ?? "";
  try {
    return playing.source === decodeURIComponent(name);
  } catch {
    return playing.source === name;
  }
};

/** 지금 스피커로 나가는 음원 (누가 틀었든) — 틀고 멈추기 */
export function usePlayNow() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: KEY,
    queryFn: broadcastApi.playStatus,
    refetchInterval: (query) => (query.state.data?.playing ? 1_000 : 4_000),
  });
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (work: () => Promise<PlayStatus>) => {
      setBusy(true);
      try {
        await qc.cancelQueries({ queryKey: KEY }); // 먼저 떠난 확인이 늦게 와서 되돌리지 않게
        qc.setQueryData(KEY, await work());
        return true;
      } catch (e) {
        toast.error((e as Error).message);
        void qc.invalidateQueries({ queryKey: KEY });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [qc],
  );

  return {
    playing: q.data?.playing ?? null,
    last: q.data?.last ?? null,
    /** 상태를 받은 때 (이 기기 시계) */
    at: q.dataUpdatedAt,
    busy,
    play: (source: string, targets: string[]) => run(() => broadcastApi.play(source, targets)),
    stop: () => run(broadcastApi.stopPlay),
  };
}

/** 지금 몇 초째인지 — 1초마다 받는 값 사이를 이어 준다 */
export function usePlayPosition(playing: PlayingNow | null, at: number) {
  const [now, setNow] = useState(() => Date.now());
  const on = playing?.state === "playing";
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [on]);
  if (!playing || !on) return 0;
  const pos = playing.elapsed + Math.max(0, now - at) / 1000;
  return Math.min(pos, playing.seconds ?? pos);
}

/** 다음 종까지 얼마나 틀 수 있는지 — 막힘과 화면에 보일 한 줄 */
export function usePlayRoom(seconds: number | null | undefined, playing: PlayingNow | null) {
  const guard = useBellGuard();
  const room = guard.status?.playSeconds ?? null;
  const time = guard.bell?.time ?? "";
  if (playing) return { blocked: false, line: playing.cut ? `${playing.cut.bell} 종 전에 멈춰요` : "", countdown: guard.countdown };
  const blocked = room !== null && room < 5; // 서버 play_now.MIN_PLAY_S
  const line = blocked ? `${time} 종이 곧 울려요` : room !== null && (seconds ?? 0) > room ? `${time} 종 전에 멈춰요` : "";
  return { blocked, line, countdown: guard.countdown };
}

/** 나가던 음원이 저절로 멈췄거나 못 나갔을 때 한 번 알린다 — 화면 틀에서 한 번만 쓴다 */
export function usePlayEndToast({ playing, last }: { playing: PlayingNow | null; last: PlayStatus["last"] }) {
  const watching = useRef<string | null>(null);
  useEffect(() => {
    if (playing) watching.current = playing.id;
    else if (watching.current && last?.id === watching.current) {
      watching.current = null;
      if (!last.ok) toast.error(last.message ?? "음원을 틀지 못했어요");
      else if (last.reason === "bell") toast.success(`${last.bell ?? ""} 종 때문에 멈췄어요`.trim());
    }
  }, [playing, last]);
}
