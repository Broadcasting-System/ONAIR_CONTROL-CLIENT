"use client";

import { usePathname } from "next/navigation";
import { Square } from "lucide-react";
import NeonButton from "@/components/common/NeonButton";
import { fmtDur } from "@/components/file/audio";
import { TEST_SPEAKER_LABEL, isTestSpeaker } from "@/constants/testSpeaker";
import { useMe } from "@/hooks/useMe";
import { usePlayEndToast, usePlayNow, usePlayPosition, usePlayWindow } from "@/hooks/usePlayNow";
import { useSpeakerMatrix } from "@/hooks/useSpeakerMatrix";
import { cn } from "@/lib/utils";
import PlayWindow from "./PlayWindow";

/** 폰에서 탭 바로 위에 버튼 줄이 고정된 화면 — 재생 바를 그 위로 올린다 */
const LIFT = ["/time", "/media"];

/** '학교 전체' · '2학년' · '1-1, 1-2' · '방송실 외 3곳' */
function placeText(targets: string[], names: string[]) {
  if (targets.some(isTestSpeaker)) return TEST_SPEAKER_LABEL;
  const has = new Set(targets);
  if (names.length > 0 && names.every((n) => has.has(n))) return "학교 전체";
  for (const g of ["1", "2", "3"]) {
    const ids = names.filter((n) => new RegExp(`^${g}-\\d`).test(n));
    if (ids.length > 1 && ids.length === targets.length && ids.every((n) => has.has(n))) return `${g}학년`;
  }
  return targets.length <= 2 ? targets.join(", ") : `${targets[0]} 외 ${targets.length - 1}곳`;
}

/** 음원 재생 창과, 창을 닫아도 어느 화면에서든 남는 재생 바 (다른 부원이 튼 것도 보이고 멈춘다) */
export default function PlayHost() {
  const pathname = usePathname();
  const now = usePlayNow();
  const { item, close } = usePlayWindow();
  const { names } = useSpeakerMatrix();
  const { canOperate } = useMe();
  const { playing } = now;
  const pos = usePlayPosition(playing, now.at);
  usePlayEndToast(now);

  if (item) return <PlayWindow key={item.source} item={item} now={now} onClose={close} />;
  if (!playing) return null;
  const { seconds } = playing;
  return (
    <>
      {/* 바에 가려지는 만큼 화면 끝을 늘린다 */}
      <div aria-hidden className="h-[84px]" />
      <div
        role="region"
        aria-label="재생 중인 음원"
        className={cn(
          "fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[45] flex items-center gap-3 rounded-[20px] border border-[#FF3B3B]/45 bg-[#141012] px-4 py-3.5 shadow-[0_20px_60px_rgba(0,0,0,.7),0_0_40px_-12px_rgba(255,59,59,.55)] md:bottom-7 md:left-[calc(50%+122px)] md:right-auto md:w-[min(780px,calc(100vw-300px))] md:-translate-x-1/2 md:gap-5 md:px-6",
          LIFT.some((path) => pathname.startsWith(path)) && "max-md:bottom-[calc(142px+env(safe-area-inset-bottom))]",
        )}
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF3B3B] shadow-[0_0_10px_#FF3B3B]" />
        <div className="min-w-0 max-md:flex-1 md:w-[190px]">
          <div className="truncate font-pretendard text-[16px] font-bold text-white">{playing.title}</div>
          <div className="mt-0.5 truncate font-pretendard text-[13px] text-white/60">{placeText(playing.targets, names)}</div>
        </div>
        <div className="relative h-[5px] flex-1 rounded-full bg-white/15 max-md:hidden">
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-[#FF3B3B] shadow-[0_0_12px_rgba(255,59,59,.7)]"
            style={{ width: `${seconds ? Math.min(100, (pos / seconds) * 100) : 0}%` }}
          />
          {playing.cut && !!seconds && (
            <span className="absolute -top-[7px] h-[19px] w-[2px] rounded bg-white" style={{ left: `${(playing.cut.seconds / seconds) * 100}%` }} />
          )}
        </div>
        <span className="shrink-0 font-orbitron text-[14px] font-semibold tabular-nums text-white">
          {fmtDur(pos) || "0:00"} {!!seconds && <span className="text-white/40 max-md:hidden">/ {fmtDur(seconds)}</span>}
        </span>
        {canOperate && (
          <NeonButton disabled={now.busy} onClick={() => void now.stop()} icon={<Square fill="currentColor" />} className="w-[136px] shrink-0">
            멈추기
          </NeonButton>
        )}
      </div>
    </>
  );
}
