"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Pause, Play, Search, Square } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import NeonButton from "@/components/common/NeonButton";
import { fmtDur, useAudio } from "@/components/file/audio";
import { trackAudioUrl, useBellTracks } from "@/hooks/useBellTracks";
import { useFiles } from "@/hooks/useFiles";
import { deviceSource, sameSource, usePlayNow, usePlayRoom } from "@/hooks/usePlayNow";
import { cn } from "@/lib/utils";
import BellLine from "./BellLine";
import TargetPicker from "./TargetPicker";
import { Block, Segmented } from "./parts";

interface Item {
  source: string;
  title: string;
  no?: string;
  url: string;
  seconds?: number | null;
}

function Row({ item, selected, onSelect }: { item: Item; selected: boolean; onSelect: (seconds: number) => void }) {
  const a = useAudio(item.url, item.seconds == null ? "metadata" : "none");
  const seconds = item.seconds ?? a.dur;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={item.title}
      onClick={() => onSelect(seconds)}
      onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && onSelect(seconds)}
      className={cn(
        "flex min-w-0 cursor-pointer items-center gap-3 rounded-[13px] px-3 py-2.5 transition-colors",
        selected ? "bg-[#FF3B3B]/[0.09] outline outline-[1.5px] -outline-offset-1 outline-[#FF3B3B]/55" : "bg-white/[0.035] hover:bg-white/[0.07]",
      )}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          a.toggle();
        }}
        aria-label={a.on ? "멈춤" : "들어 보기"}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#0a0a0c]"
      >
        {a.on ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" className="ml-0.5" />}
      </button>
      {item.no && <span className="w-9 shrink-0 font-orbitron text-[14px] font-semibold tabular-nums text-white/55">{item.no}</span>}
      <span className="min-w-0 flex-1 truncate font-pretendard text-[15px] font-bold text-white">{item.title}</span>
      <span className="shrink-0 font-orbitron text-[13px] font-semibold tabular-nums text-white/70">{fmtDur(seconds)}</span>
    </div>
  );
}

/** 방송 '음원' 탭 — 올린 음원이나 시보 음원을 골라 바로 튼다 */
export default function AudioPanel({
  names,
  targets,
  setTargets,
  canOperate,
  testSpeaker,
}: {
  names: string[];
  targets: string[];
  setTargets: (next: string[]) => void;
  canOperate: boolean;
  testSpeaker?: boolean;
}) {
  const [from, setFrom] = useState<"file" | "bell">("file");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<{ source: string; seconds: number } | null>(null);
  const { files, down, fetchFiles } = useFiles();
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void fetchFiles().then(() => setLoaded(true));
  }, [fetchFiles]);
  const { info } = useBellTracks();
  const now = usePlayNow();
  const room = usePlayRoom(picked?.seconds, now.playing);

  const items = useMemo<Item[]>(() => {
    const all: Item[] =
      from === "file"
        ? files.audio.map((f) => ({ source: f.fileUrl, title: f.fileName.replace(/\.[^.]+$/, ""), url: f.fileUrl }))
        : (info?.tracks ?? [])
            .filter((t) => t.audio)
            .map((t) => ({ source: deviceSource(t.no), title: t.name, no: t.no, url: trackAudioUrl(t.no, info?.syncedAt ?? null), seconds: t.seconds }));
    const needle = q.trim().toLowerCase();
    return all.filter((i) => !needle || `${i.no ?? ""} ${i.title}`.toLowerCase().includes(needle));
  }, [from, files.audio, info, q]);
  const ready = from === "file" ? loaded && !down : !!info;

  return (
    <>
      <Block>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            value={from}
            onChange={setFrom}
            options={[
              { value: "file", label: "음원 파일" },
              { value: "bell", label: "시보 음원" },
            ]}
          />
          <label className="flex h-11 min-w-[160px] flex-1 items-center gap-2 rounded-[11px] border border-white/10 bg-[#0c0d0f] px-3 text-white/35 focus-within:border-white/30 md:h-10">
            <Search size={15} className="shrink-0" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="음원 찾기"
              placeholder="이름으로 찾기"
              className="min-w-0 flex-1 bg-transparent font-pretendard text-[15px] text-white outline-none placeholder:text-white/35 md:text-[14px]"
            />
          </label>
        </div>
        <div className="-m-0.5 flex max-h-[318px] flex-col gap-1.5 overflow-y-auto p-0.5 [scrollbar-width:thin]">
          {items.map((i) => (
            <Row
              key={i.url}
              item={i}
              selected={now.playing ? sameSource(now.playing, i.source) : picked?.source === i.source}
              onSelect={(seconds) => setPicked({ source: i.source, seconds })}
            />
          ))}
          {ready && items.length === 0 && <EmptyState className="py-12">{q ? "찾는 음원이 없어요" : "음원이 없어요"}</EmptyState>}
        </div>
      </Block>
      <Block>
        <TargetPicker names={names} selected={now.playing?.targets ?? targets} onChange={setTargets} disabled={!!now.playing} testSpeaker={testSpeaker} />
      </Block>
      {room.line && (
        <Block>
          <BellLine text={room.line} countdown={room.countdown} />
        </Block>
      )}
      {now.playing ? (
        <NeonButton size="lg" disabled={!canOperate || now.busy} onClick={() => void now.stop()} icon={<Square fill="currentColor" />} className="w-full">
          멈추기
        </NeonButton>
      ) : (
        <NeonButton
          size="lg"
          disabled={!canOperate || now.busy || !picked || targets.length === 0 || room.blocked}
          onClick={() => picked && void now.play(picked.source, targets)}
          icon={now.busy ? <Loader2 className="animate-spin" /> : <Play fill="currentColor" />}
          className="w-full"
        >
          재생
        </NeonButton>
      )}
    </>
  );
}
