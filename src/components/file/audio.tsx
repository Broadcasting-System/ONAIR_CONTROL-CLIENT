"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { toast } from "@/components/common/Toast";
import { cn } from "@/lib/utils";

/** 파일·시보 음원이 같이 쓰는 소리 부품 */

export const fmtSize = (b: number) =>
  !b ? "" : b >= 1e9 ? `${(b / 1e9).toFixed(1)}GB` : b >= 1e6 ? `${Math.round(b / 1e6)}MB` : b >= 1e3 ? `${Math.round(b / 1e3)}KB` : `${b}B`;
export const fmtDur = (s?: number) => {
  if (!s || !isFinite(s)) return "";
  const t = Math.round(s);
  const p = (n: number) => String(n).padStart(2, "0");
  return t >= 3600 ? `${Math.floor(t / 3600)}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}` : `${Math.floor(t / 60)}:${p(t % 60)}`;
};

// ---------------------------------------------------------------- 음원 한 번에 하나

let playing: HTMLAudioElement | null = null;
export function useAudio(url: string, preload: "metadata" | "none" = "metadata") {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  const [dur, setDur] = useState(0);
  const [pos, setPos] = useState(0);
  useEffect(() => {
    const a = new Audio();
    a.preload = preload;
    a.src = url;
    ref.current = a;
    a.onloadedmetadata = () => setDur(a.duration);
    a.ontimeupdate = () => setPos(a.currentTime);
    a.onpause = () => setOn(false);
    a.onplay = () => setOn(true);
    a.onended = () => setPos(0);
    return () => {
      a.pause();
      if (playing === a) playing = null;
      a.src = "";
    };
  }, [url, preload]);
  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) {
      if (playing && playing !== a) playing.pause();
      playing = a;
      void a.play().catch(() => toast.error("재생하지 못했어요"));
    } else a.pause();
  };
  const seek = (t: number) => {
    if (ref.current) ref.current.currentTime = t;
  };
  return { on, dur, pos, toggle, seek };
}

export function Waveform({ seed, played, bars = 34, className }: { seed: string; played: number; bars?: number; className?: string }) {
  const hs = useMemo(() => {
    let h = 0;
    for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return Array.from({ length: bars }, (_, i) => {
      h = (h * 1103515245 + 12345 + i) >>> 0;
      return 22 + (h % 78);
    });
  }, [seed, bars]);
  return (
    <div className={cn("flex h-[30px] items-center gap-[2px]", className)}>
      {hs.map((v, i) => (
        <i key={i} className="w-[3px] rounded-sm" style={{ height: `${v}%`, background: i / bars < played ? "#fff" : "rgba(255,255,255,0.3)" }} />
      ))}
    </div>
  );
}

/** 큰 재생 판 — 재생·자리 옮기기 */
export function AudioDetail({ url, seed }: { url: string; seed: string }) {
  const a = useAudio(url);
  return (
    <div className="flex aspect-video flex-col justify-center gap-4 rounded-xl bg-[#0d0e11] px-5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={a.toggle} aria-label={a.on ? "멈춤" : "들어 보기"} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0a0a0c]">
          {a.on ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
        </button>
        <span className="font-orbitron text-[14px] font-semibold tabular-nums">
          {fmtDur(a.pos) || "0:00"} <span className="text-white/40">/ {fmtDur(a.dur) || "-"}</span>
        </span>
      </div>
      <div
        className="cursor-pointer"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (a.dur) a.seek(((e.clientX - r.left) / r.width) * a.dur);
        }}
      >
        <Waveform seed={seed} played={a.dur ? a.pos / a.dur : 0} bars={48} className="h-10" />
      </div>
    </div>
  );
}
