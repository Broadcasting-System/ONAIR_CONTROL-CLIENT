"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EffectKind, LightingEffect } from "@/types/lighting";

/** 효과 이름 (화면 글자) */
export const EFFECT_NAMES: Record<EffectKind, string> = {
  strobe: "깜빡임",
  party: "난리",
  rainbow: "무지개",
  pulse: "숨쉬기",
};

export const EFFECT_SECONDS = [5, 10, 20, 30, 60] as const;
/** 깜빡임을 길게 누르면 이만큼 켜 두고 손을 떼면 멈춘다 */
export const HOLD_SECONDS = 60;
const HOLD_MS = 400;

// 깜빡이는 효과 — 음악 조명 설정에서 스트로브를 막으면 같이 막는다
export const FLASHING: EffectKind[] = ["strobe", "party"];

const svg = (d: ReactNode) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden
  >
    {d}
  </svg>
);

const ICONS: Record<EffectKind, ReactNode> = {
  strobe: svg(<path d="M13 2L4 14h7l-1 8 9-12h-7z" />),
  party: svg(
    <path d="M12 2v5M12 17v5M2 12h5M17 12h5M4.9 4.9l3.5 3.5M15.6 15.6l3.5 3.5M4.9 19.1l3.5-3.5M15.6 8.4l3.5-3.5" />,
  ),
  rainbow: svg(<path d="M3 17a9 9 0 0 1 18 0M6.5 17a5.5 5.5 0 0 1 11 0M10 17a2 2 0 0 1 4 0" />),
  pulse: svg(<path d="M2 12c2.5-6 5-6 7.5 0s5 6 7.5 0 3.5-4 5-2" />),
};

const KINDS: EffectKind[] = ["strobe", "party", "rainbow", "pulse"];

export const GHOST =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-white/10 bg-white/5 px-3 font-pretendard text-[14px] font-medium text-white/75 transition-colors enabled:hover:bg-white/10 enabled:hover:text-white disabled:cursor-not-allowed";

function Segmented<T extends number>({
  options,
  value,
  label,
  onChange,
}: {
  options: T[];
  value: T;
  label: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <div
      className="grid gap-1 rounded-[10px] bg-white/5 p-1"
      style={{ gridTemplateColumns: `repeat(${options.length},minmax(0,1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          onClick={() => onChange(o)}
          className={cn(
            "h-9 rounded-[7px] font-pretendard text-[14px] font-medium transition-colors max-md:h-11",
            o === value ? "bg-white/20 text-white" : "text-white/55 hover:text-white/80",
          )}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

/** 효과 제목 줄 — 오른쪽 '10초 · 1초 4번' 을 누르면 길이·빠르기 */
export function EffectHead({
  seconds,
  rate,
  maxRate,
  showRate,
  onSeconds,
  onRate,
}: {
  seconds: number;
  rate: number;
  maxRate: number;
  /** 깜빡임이 막혀 있으면 빠르기는 숨긴다 */
  showRate: boolean;
  onSeconds: (s: number) => void;
  onRate: (r: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const rates = Array.from({ length: Math.max(1, maxRate) }, (_, i) => i + 1);

  return (
    <div ref={box} className="relative flex items-center justify-between">
      <span className="font-pretendard text-[16px] font-bold text-white">효과</span>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(GHOST, "h-9 pr-2 tabular-nums max-md:h-11")}
      >
        {showRate ? `${seconds}초 · 1초 ${rate}번` : `${seconds}초`}
        <ChevronRight size={16} strokeWidth={1.5} aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-20 flex w-[300px] max-w-[calc(100vw-40px)] flex-col gap-3.5 rounded-2xl border border-white/12 bg-[#1C1C1C] p-4 shadow-[0_18px_40px_rgba(0,0,0,0.7)] max-md:top-12">
          <span className="font-pretendard text-[16px] font-bold text-white">효과</span>
          <div className="flex flex-col gap-2">
            <span className="font-pretendard text-[14px] text-white/55">길이</span>
            <Segmented
              options={[...EFFECT_SECONDS]}
              value={seconds}
              label={(s) => `${s}초`}
              onChange={onSeconds}
            />
          </div>
          {showRate && (
            <div className="flex flex-col gap-2">
              <span className="font-pretendard text-[14px] text-white/55">깜빡임 빠르기</span>
              <Segmented options={rates} value={rate} label={(r) => `${r}번`} onChange={onRate} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** 효과 네 개 — 누르면 정한 길이만큼, 깜빡임은 길게 누르면 누르는 동안만 */
export function EffectKeys({
  effect,
  left,
  disabled,
  blocked,
  onRun,
  onHold,
  onStop,
}: {
  effect: LightingEffect | null;
  /** 도는 효과의 남은 초 */
  left: number;
  disabled?: boolean;
  /** 막힌 효과 (스트로브 꺼짐) */
  blocked: EffectKind[];
  onRun: (k: EffectKind) => void;
  /** 깜빡임 길게 누름 시작 */
  onHold: () => void;
  onStop: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const skipClick = useRef(false);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const release = () => {
    clear();
    if (held.current) {
      held.current = false;
      skipClick.current = true;
      onStop();
    }
  };
  useEffect(() => clear, []);

  return (
    <div data-tour="lighting.effects" className="grid grid-cols-4 gap-2">
      {KINDS.map((k) => {
        const on = effect?.kind === k && left > 0;
        const off = disabled || blocked.includes(k);
        const hold = k === "strobe";
        return (
          <button
            key={k}
            type="button"
            disabled={off}
            aria-pressed={on}
            onContextMenu={hold ? (e) => e.preventDefault() : undefined}
            onPointerDown={
              hold
                ? () => {
                    clear();
                    held.current = false;
                    timer.current = setTimeout(() => {
                      held.current = true;
                      onHold();
                    }, HOLD_MS);
                  }
                : undefined
            }
            onPointerUp={hold ? release : undefined}
            onPointerLeave={hold ? release : undefined}
            onPointerCancel={hold ? release : undefined}
            onClick={() => {
              if (skipClick.current) {
                skipClick.current = false;
                return;
              }
              // 도는 효과를 다시 누르면 멈춘다
              if (on) onStop();
              else onRun(k);
            }}
            className={cn(
              "relative flex h-16 select-none flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border bg-[#141416] font-mbc text-[16px] transition-colors [-webkit-touch-callout:none] disabled:cursor-not-allowed max-md:h-14 max-md:text-[14px]",
              blocked.includes(k) && "opacity-40",
              on
                ? "border-[#FF3B3B]/70 text-white [&>svg]:text-[#FF3B3B]"
                : "border-white/[0.08] text-white/80 enabled:hover:border-white/20 [&>svg]:text-white/55",
            )}
          >
            {ICONS[k]}
            <span>{EFFECT_NAMES[k]}</span>
            {on && effect && (
              <span
                className="absolute bottom-0 left-0 h-[3px] bg-[#FF3B3B] transition-[width] duration-300 ease-linear"
                style={{
                  width: `${Math.max(0, Math.min(100, (left / Math.max(1, effect.seconds)) * 100))}%`,
                }}
                aria-hidden
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
