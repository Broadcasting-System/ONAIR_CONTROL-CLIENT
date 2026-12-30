"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Play, Square, X } from "lucide-react";
import BellLine from "@/components/broadcast/BellLine";
import TargetPicker, { useBroadcastTargets } from "@/components/broadcast/TargetPicker";
import NeonButton from "@/components/common/NeonButton";
import Portal from "@/components/common/Portal";
import { fmtDur, useAudio, Waveform } from "@/components/file/audio";
import { SpeakerFloorMap } from "@/components/speaker/SpeakerFloorMap";
import { useMe } from "@/hooks/useMe";
import { sameSource, usePlayPosition, usePlayRoom, type PlayItem, type usePlayNow } from "@/hooks/usePlayNow";
import { useSpeakerMatrix } from "@/hooks/useSpeakerMatrix";
import { FLOOR_KEYS, SPEAKER_COVERAGE } from "@/lib/speakerCoverage";
import { cn } from "@/lib/utils";
import type { SpeakerZone } from "@/types/speaker";

/** 고른 곳이 가장 많은 층부터 보여 준다 */
const floorOf = (targets: string[]) => {
  const n = (f: string) => targets.filter((t) => SPEAKER_COVERAGE[t]?.floors.includes(f)).length;
  return FLOOR_KEYS.reduce((best, f) => (n(f) > n(best) ? f : best), FLOOR_KEYS[0]);
};

/** 음원을 고른 곳에 바로 튼다 — 왼쪽 음원·대상·재생, 오른쪽 층 지도 (폰은 지도 대신 '직접 고르기'). 재생 중에도 그 자리 */
export default function PlayWindow({ item, now, onClose }: { item: PlayItem; now: ReturnType<typeof usePlayNow>; onClose: () => void }) {
  const { names } = useSpeakerMatrix();
  const { isSuperadmin } = useMe();
  const base = useBroadcastTargets(names, isSuperadmin);
  const [picked, setPicked] = useState<string[] | null>(item.targets ?? null);
  const mine = sameSource(now.playing, item.source) ? now.playing : null;
  const other = mine ? null : now.playing;
  const targets = mine?.targets ?? picked ?? base.selected;
  const [floorPick, setFloor] = useState<string | null>(null);
  const floor = floorPick ?? floorOf(targets);

  const audio = useAudio(item.audioUrl);
  const seconds = mine?.seconds ?? item.seconds ?? audio.dur;
  const pos = usePlayPosition(mine, now.at);
  const room = usePlayRoom(seconds, now.playing);
  const zones = useMemo<SpeakerZone[]>(
    () => names.map((n) => ({ id: n, name: n, status: targets.includes(n) ? "on" : "off" })),
    [names, targets],
  );
  const change = (next: string[]) => !mine && setPicked(next);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <Portal>
      <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 backdrop-blur-sm md:items-center md:p-6">
        <div className="absolute inset-0" onClick={onClose} />
        <div
          role="dialog"
          aria-label={`${item.title} 재생`}
          className={cn(
            "relative grid max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] border bg-[#121214] shadow-2xl transition-[border-color,box-shadow] duration-300 md:max-w-[1120px] md:grid-cols-[320px_minmax(0,1fr)] md:rounded-[24px]",
            mine ? "border-[#FF3B3B]/50 shadow-[0_0_80px_-20px_rgba(255,59,59,.6)]" : "border-white/[0.09]",
          )}
        >
          <button type="button" aria-label="닫기" onClick={onClose} className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-white/45 hover:text-white">
            <X size={19} />
          </button>
          <div className="flex min-w-0 flex-col border-white/[0.07] bg-[radial-gradient(130%_60%_at_50%_0%,rgba(255,59,59,.14),transparent_70%)] p-7 pb-[calc(28px+env(safe-area-inset-bottom))] md:border-r md:pb-7">
            <Waveform seed={item.title} played={mine ? pos / (seconds || 1) : 1} bars={42} className="h-16 justify-between max-md:mr-10 max-md:overflow-hidden" />
            <h2 className="mt-7 break-words font-mbc text-[26px] leading-tight text-white">{item.title}</h2>
            <p className="mt-3 min-h-[22px] font-orbitron text-[15px] font-semibold tabular-nums text-white/55">
              {mine && (
                <>
                  <span className="text-white">{fmtDur(pos) || "0:00"}</span> <span className="text-white/40">/ </span>
                </>
              )}
              {fmtDur(seconds)}
            </p>
            <div className="mt-8">
              <TargetPicker names={names} selected={targets} onChange={change} disabled={!!mine} testSpeaker={isSuperadmin} />
            </div>
            <div className="mt-auto flex flex-col gap-5 pt-8">
              {other ? <BellLine text={`${other.title} 나가는 중`} /> : room.line && <BellLine text={room.line} countdown={room.countdown} />}
              {now.playing ? (
                <NeonButton size="lg" disabled={now.busy} onClick={() => void now.stop()} icon={<Square fill="currentColor" />} className="w-full">
                  멈추기
                </NeonButton>
              ) : (
                <NeonButton
                  size="lg"
                  disabled={now.busy || room.blocked || targets.length === 0}
                  onClick={() => void now.play(item.source, targets)}
                  icon={now.busy ? <Loader2 className="animate-spin" /> : <Play fill="currentColor" />}
                  className="w-full"
                >
                  재생
                </NeonButton>
              )}
            </div>
          </div>
          <div className="hidden min-w-0 p-6 pr-14 md:block">
            <SpeakerFloorMap
              zones={zones}
              onToggle={(id) => change(targets.includes(id) ? targets.filter((t) => t !== id) : [...targets, id])}
              floor={floor}
              onFloorChange={setFloor}
              mapHeight="440px"
              countLabel="선택"
            />
          </div>
        </div>
      </div>
    </Portal>
  );
}
