"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useThrottledSend } from "./useThrottledSend";

const KEY_STEP = 5;

/** 가로 밝기 슬라이더 (0~100%) — 흰 손잡이, 켜진 만큼 조명 색 */
export default function BrightnessSlider({
  value,
  color,
  label,
  off,
  disabled,
  onChange,
  className,
  tour,
}: {
  value: number;
  color: string;
  label: string;
  /** 암전 — 0 자리에 손잡이 */
  off?: boolean;
  disabled?: boolean;
  onChange: (v: number) => void;
  className?: string;
  tour?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const send = useThrottledSend(onChange);
  const v = drag ?? (off ? 0 : value);

  const at = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return v;
    return Math.round(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 100);
  };

  return (
    <div
      data-tour={tour}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={`${label} 밝기`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-disabled={disabled}
      className={cn(
        "relative h-[52px] min-w-0 flex-1 touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/30 max-md:h-11",
        disabled ? "cursor-not-allowed" : "cursor-ew-resize",
        className,
      )}
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const next = at(e.clientX);
        setDrag(next);
        send(next, true);
      }}
      onPointerMove={(e) => {
        if (drag === null) return;
        const next = at(e.clientX);
        setDrag(next);
        send(next);
      }}
      onPointerUp={(e) => {
        if (drag === null) return;
        const next = at(e.clientX);
        setDrag(null);
        send(next, true);
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        if (disabled) return;
        const delta =
          e.key === "ArrowRight" || e.key === "ArrowUp"
            ? KEY_STEP
            : e.key === "ArrowLeft" || e.key === "ArrowDown"
              ? -KEY_STEP
              : 0;
        if (!delta) return;
        e.preventDefault();
        send(Math.max(0, Math.min(100, v + delta)), true);
      }}
    >
      {/* 손잡이 반 폭만큼 양쪽을 들여 0·100 에서도 손잡이가 밖으로 안 나간다 */}
      <div
        ref={trackRef}
        className="absolute inset-x-3 top-1/2 h-1 -translate-y-1/2 rounded-sm bg-white/10"
      >
        <div
          className="absolute inset-y-0 left-0 rounded-sm"
          style={{
            width: `${v}%`,
            background: color,
            boxShadow: v > 0 ? `0 0 8px ${color}` : "none",
          }}
          aria-hidden
        />
        <div
          className={cn(
            "absolute top-1/2 h-7 w-6 -translate-x-1/2 -translate-y-1/2 rounded-md bg-[#ececec] shadow-[0_3px_10px_rgba(0,0,0,0.7)] transition-transform",
            drag !== null && "scale-105",
          )}
          style={{ left: `${v}%` }}
          aria-hidden
        />
      </div>
    </div>
  );
}
