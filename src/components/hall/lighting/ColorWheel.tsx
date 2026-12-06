"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  WHEEL_SAT_RADIUS,
  pointFromXY,
  pointHex,
  xyFromPoint,
  type WheelPoint,
} from "@/lib/colorWheel";
import { useThrottledSend } from "./useThrottledSend";

const HUE_STEP = 5;
const SAT_STEP = 0.05;

const WHEEL_BG =
  `radial-gradient(circle,#fff 0%,rgba(255,255,255,0) ${WHEEL_SAT_RADIUS * 100}%),` +
  "conic-gradient(#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000)";

/**
 * 색 바퀴 — 둘레가 색상, 가운데가 흰색. 끄는 동안은 띄엄띄엄 보내고 놓을 때 마지막 값을 꼭 보낸다.
 * value 가 null 이면 (바퀴로 못 만드는 색) 표시 점을 숨긴다.
 */
export default function ColorWheel({
  value,
  off,
  disabled,
  onChange,
  className,
}: {
  value: WheelPoint | null;
  /** 회색으로 (암전·연결 안 됨·색 없는 조명) */
  off?: boolean;
  disabled?: boolean;
  onChange: (p: WheelPoint) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<WheelPoint | null>(null);
  const send = useThrottledSend(onChange);
  const p = drag ?? value;
  const xy = p ? xyFromPoint(p) : null;

  const at = (clientX: number, clientY: number): WheelPoint => {
    const rect = ref.current!.getBoundingClientRect();
    const r = rect.width / 2;
    return pointFromXY((clientX - rect.left - r) / r, (clientY - rect.top - r) / r);
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="색 바퀴"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={p ? Math.round(p.h) : undefined}
      aria-disabled={disabled}
      className={cn(
        "relative aspect-square w-full shrink-0 touch-none rounded-full outline-none transition-[opacity,filter] focus-visible:ring-2 focus-visible:ring-white/40",
        off && "brightness-[0.3] grayscale",
        disabled ? "cursor-not-allowed" : "cursor-crosshair",
        className,
      )}
      style={{ background: WHEEL_BG }}
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const next = at(e.clientX, e.clientY);
        setDrag(next);
        send(next, true);
      }}
      onPointerMove={(e) => {
        if (drag === null) return;
        const next = at(e.clientX, e.clientY);
        setDrag(next);
        send(next);
      }}
      onPointerUp={(e) => {
        if (drag === null) return;
        const next = at(e.clientX, e.clientY);
        setDrag(null);
        send(next, true);
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        if (disabled) return;
        const base = p ?? { h: 0, s: 0 };
        let next: WheelPoint | null = null;
        if (e.key === "ArrowRight") next = { ...base, h: (base.h + HUE_STEP) % 360 };
        else if (e.key === "ArrowLeft") next = { ...base, h: (base.h - HUE_STEP + 360) % 360 };
        else if (e.key === "ArrowUp") next = { ...base, s: Math.min(1, base.s + SAT_STEP) };
        else if (e.key === "ArrowDown") next = { ...base, s: Math.max(0, base.s - SAT_STEP) };
        if (!next) return;
        e.preventDefault();
        send(next, true);
      }}
    >
      {xy && p && (
        <span
          className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_2px_10px_rgba(0,0,0,0.6)] max-md:h-6 max-md:w-6"
          style={{ left: `${50 + xy.x * 50}%`, top: `${50 + xy.y * 50}%`, background: pointHex(p) }}
          aria-hidden
        />
      )}
    </div>
  );
}
