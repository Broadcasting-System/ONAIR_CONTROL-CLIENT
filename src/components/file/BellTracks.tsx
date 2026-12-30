"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Loader2, Music, Pause, Pencil, Play, Plus, RefreshCw, Trash2, Unplug, X } from "lucide-react";
import ConfirmModal from "@/components/common/ConfirmModal";
import EmptyState from "@/components/common/EmptyState";
import InputModal from "@/components/common/InputModal";
import NeonButton from "@/components/common/NeonButton";
import Portal from "@/components/common/Portal";
import { toast } from "@/components/common/Toast";
import type { DeviceTracksInfo, ManagedTrack } from "@/constants/deviceBell";
import { trackAudioUrl, useBellTracks } from "@/hooks/useBellTracks";
import { useMe } from "@/hooks/useMe";
import { SERVER_DOWN } from "@/lib/serverDown";
import { cn } from "@/lib/utils";
import { AudioDetail, fmtDur, fmtSize, useAudio } from "./audio";

/** 시보 음원 — 장비(DMC-1000C) 안의 음원. 보기·듣기는 서버 사본으로, 바꿀 때만 서버가 장비 USB 를 잠깐 켠다. */

const ACCEPT = ".mp3,.wav,.m4a,.aac,.ogg,.flac";
const FIELD =
  "h-11 w-full rounded-xl border border-white/10 bg-[#141414] px-3.5 font-pretendard text-[15px] text-white outline-none placeholder:text-white/30 focus:border-white/30";

function jobText(job: NonNullable<DeviceTracksInfo["job"]>) {
  if (job.step === "connect") return "장비와 연결하는 중";
  if (job.step === "close") return "장비 연결을 끊는 중";
  if (job.step === "copy") return `소리 받는 중 ${job.done}/${job.total}`;
  return { add: "장비에 넣는 중", replace: "소리 바꾸는 중", rename: "이름 바꾸는 중", delete: "지우는 중", import: "불러오는 중" }[job.kind];
}

function TrackRow({ t, url, selected, onSelect }: { t: ManagedTrack; url: string; selected: boolean; onSelect: () => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${t.no} ${t.name}`}
      onClick={onSelect}
      onKeyDown={(e) => e.key === "Enter" && onSelect()}
      className={cn(
        "flex min-w-0 cursor-pointer items-center gap-3 rounded-[13px] px-3 py-2.5 transition-colors",
        selected ? "bg-[#FF3B3B]/[0.09] outline outline-[1.5px] outline-[#FF3B3B]/55" : "bg-white/[0.035] hover:bg-white/[0.06]",
      )}
    >
      {t.audio ? (
        <RowPlay url={url} />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-white/25">
          <Music size={14} />
        </span>
      )}
      <span className="w-9 shrink-0 font-orbitron text-[14px] font-semibold tabular-nums text-white/55">{t.no}</span>
      <span className="min-w-0 flex-1 truncate font-pretendard text-[15px] font-bold">{t.name}</span>
      {t.uses > 0 && (
        <span className="shrink-0 whitespace-nowrap rounded-md border border-white/20 px-1.5 py-0.5 font-pretendard text-[11.5px] font-semibold text-white/75">
          시보 {t.uses}개
        </span>
      )}
      <span className="w-11 shrink-0 text-right font-orbitron text-[13px] font-semibold tabular-nums text-white/70">{fmtDur(t.seconds ?? 0)}</span>
    </div>
  );
}

function RowPlay({ url }: { url: string }) {
  const a = useAudio(url, "none");
  return (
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
  );
}

function AddModal({ taken, onClose, onAdd }: { taken: Map<string, string>; onClose: () => void; onAdd: (no: string, name: string, file: File) => Promise<boolean> }) {
  // 비어 있는 번호 가운데 지금 쓰는 가장 큰 번호 다음
  const [no, setNo] = useState(() => {
    const max = Math.max(0, ...[...taken.keys()].map(Number));
    if (max < 255) return String(max + 1);
    return String(Array.from({ length: 255 }, (_, i) => i + 1).find((n) => !taken.has(String(n).padStart(3, "0"))) ?? "");
  });
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const n = Number(no);
  const clash = taken.get(no.padStart(3, "0"));
  const ok = !!file && !!name.trim() && Number.isInteger(n) && n >= 1 && n <= 255 && !clash;
  return (
    <Portal>
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
        <div className="absolute inset-0" onClick={onClose} />
        <form
          role="dialog"
          aria-label="시보 음원 넣기"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ok || sending) return;
            setSending(true);
            if (await onAdd(no, name.trim(), file)) onClose();
            else setSending(false);
          }}
          className="relative z-10 w-full max-w-[460px] overflow-hidden rounded-2xl border border-white/10 bg-[#1C1C1C] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-6 py-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              <Plus size={18} className="text-red-500" />
              시보 음원 넣기
            </h2>
            <button type="button" aria-label="닫기" onClick={onClose} className="rounded-full p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white">
              <X size={20} />
            </button>
          </div>
          <div className="flex flex-col gap-4 p-6">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex h-14 items-center gap-3 rounded-xl border border-white/10 bg-[#141414] px-4 text-left font-pretendard text-[15px] hover:border-white/25"
            >
              <Music size={17} className="shrink-0 text-white/50" />
              <span className={cn("min-w-0 flex-1 truncate", !file && "text-white/45")}>{file?.name ?? "소리 파일 고르기"}</span>
            </button>
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              className="hidden"
              data-testid="track-file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setFile(f);
                if (!name) setName(f.name.normalize("NFC").replace(/\.[^.]+$/, "").replace(/^\d{1,3}[_ .-]+/, "").slice(0, 40));
              }}
            />
            <div className="flex gap-3">
              <label className="flex w-24 flex-col gap-1.5 font-mbc text-[13px] text-white/55">
                번호
                <input value={no} onChange={(e) => setNo(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" className={cn(FIELD, "font-orbitron", clash && "border-[#FF3B3B]/70")} />
              </label>
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 font-mbc text-[13px] text-white/55">
                이름
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={FIELD} />
              </label>
            </div>
            {clash && <p className="font-pretendard text-[13px] text-[#ff8a8a]">이미 있는 번호예요: {clash}</p>}
            <div className="mt-3 flex gap-3">
              <NeonButton type="button" tone="white" size="lg" onClick={onClose} className="flex-1">
                취소
              </NeonButton>
              <NeonButton type="submit" size="lg" disabled={!ok || sending} className="flex-1">
                {sending ? "올리는 중" : "넣기"}
              </NeonButton>
            </div>
          </div>
        </form>
      </div>
    </Portal>
  );
}

export default function BellTracks({ q }: { q: string }) {
  const lib = useBellTracks();
  const { canOperate, isAdmin } = useMe();
  const [selNo, setSelNo] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<ManagedTrack | null>(null);
  const [deleting, setDeleting] = useState<ManagedTrack | null>(null);
  const [replacing, setReplacing] = useState<{ t: ManagedTrack; file: File } | null>(null);
  const [asking, setAsking] = useState(false);
  const replaceInput = useRef<HTMLInputElement>(null);

  const info = lib.info;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (info?.tracks ?? []).filter((t) => !needle || `${t.no} ${t.name}`.toLowerCase().includes(needle));
  }, [info?.tracks, q]);
  const taken = useMemo(() => new Map((info?.tracks ?? []).map((t) => [t.no, t.name])), [info?.tracks]);

  if (!info) return <EmptyState className="flex-1 py-20">{lib.failed ? SERVER_DOWN : ""}</EmptyState>;

  const selected = info.tracks.find((t) => t.no === selNo) ?? null;
  const synced = info.syncedAt != null;
  const edit = canOperate && info.editable;
  const locked = !!info.job || info.usbStuck;
  const url = (t: ManagedTrack) => trackAudioUrl(t.no, info.syncedAt);

  const detail = (onClose?: () => void): ReactNode =>
    selected && (
      <div className="flex flex-col gap-4 rounded-[20px] border border-white/[0.08] bg-[rgba(14,14,17,0.82)] p-4 backdrop-blur-md">
        {onClose && (
          <button type="button" onClick={onClose} aria-label="닫기" className="-mb-1 ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10">
            <X size={18} />
          </button>
        )}
        {selected.audio && <AudioDetail key={url(selected)} url={url(selected)} seed={selected.no + selected.name} />}
        <div className="min-w-0">
          <div className="break-all font-pretendard text-[17px] font-bold">
            <span className="mr-2 font-orbitron text-[15px] text-white/50">{selected.no}</span>
            {selected.name}
          </div>
          <div className="mt-1 font-pretendard text-[13px] text-white/45">
            {[fmtDur(selected.seconds ?? 0), fmtSize(selected.size ?? 0), selected.uses ? `시보 ${selected.uses}개` : ""].filter(Boolean).join(" · ")}
          </div>
        </div>
        {edit && synced && (
          <div className="grid grid-cols-[1.45fr_1fr] gap-2">
            <NeonButton disabled={locked} onClick={() => replaceInput.current?.click()} icon={<RefreshCw />} className="col-span-2 h-10 md:h-10">
              소리 바꾸기
            </NeonButton>
            <NeonButton tone="white" disabled={locked} onClick={() => setRenaming(selected)} icon={<Pencil />} className={cn("h-10 md:h-10", !isAdmin && "col-span-2")}>
              이름 바꾸기
            </NeonButton>
            {isAdmin && (
              <NeonButton
                tone="white"
                disabled={locked}
                onClick={() => (selected.uses ? toast.error(`시보 ${selected.uses}개가 쓰고 있어요. 시보에서 먼저 바꿔 주세요`) : setDeleting(selected))}
                icon={<Trash2 />}
                className="h-10 md:h-10"
              >
                지우기
              </NeonButton>
            )}
          </div>
        )}
      </div>
    );

  return (
    <>
      {(edit || info.job || info.usbStuck) && (
        <div className="flex flex-wrap items-center gap-2">
          {info.job ? (
            <div role="status" className="flex h-10 items-center gap-2.5 rounded-[11px] border border-white/10 bg-white/[0.04] px-3.5 font-pretendard text-[14px] font-semibold md:h-9">
              <Loader2 size={15} className="animate-spin text-[#FF3B3B]" />
              {jobText(info.job)}
            </div>
          ) : info.usbStuck ? (
            <div role="alert" className="flex h-10 items-center gap-2.5 rounded-[11px] bg-[#FF3B3B]/10 px-3.5 font-pretendard text-[14px] font-semibold text-[#ff8a8a] md:h-9">
              <AlertTriangle size={15} />
              장비 USB가 켜져 있어 PC가 대신 울려요
            </div>
          ) : null}
          {edit && (
            <div className="ml-auto flex gap-2 max-md:w-full">
              {info.usbStuck && !info.job && (
                <NeonButton onClick={() => void lib.usbOff()} icon={<Unplug />} className="max-md:flex-1">
                  USB 끊기
                </NeonButton>
              )}
              <NeonButton tone={synced ? "white" : "red"} disabled={locked} onClick={() => setAsking(true)} icon={<RefreshCw />} className="max-md:flex-1">
                장비에서 불러오기
              </NeonButton>
              {synced && (
                <NeonButton disabled={locked} onClick={() => setAdding(true)} icon={<Plus />} className="max-md:flex-1">
                  넣기
                </NeonButton>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-h-0 overflow-auto pb-6 pr-0.5 pt-0.5 [scrollbar-width:thin]" data-tour="files.bell-tracks">
          {info.missing.length > 0 && synced && (
            <div role="alert" className="mb-2 flex flex-col gap-1 rounded-[13px] bg-[#FF3B3B]/10 px-3.5 py-2.5 font-pretendard text-[13.5px] font-semibold text-[#ff8a8a]">
              {info.missing.map((m) => (
                <span key={m.no}>
                  {m.no} {m.name} 음원이 장비에 없어요. 시보 {m.uses}개가 쓰고 있어요
                </span>
              ))}
            </div>
          )}
          {shown.length === 0 ? (
            <EmptyState className="py-20">{info.tracks.length ? "찾는 음원이 없어요" : "음원이 없어요"}</EmptyState>
          ) : (
            <div className="flex flex-col gap-1.5">
              {shown.map((t) => (
                <TrackRow key={t.no} t={t} url={url(t)} selected={selNo === t.no} onSelect={() => setSelNo(selNo === t.no ? null : t.no)} />
              ))}
            </div>
          )}
        </div>
        <div className="hidden min-h-0 overflow-auto md:block">{detail()}</div>
      </div>

      {selected && (
        <div className="fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] overflow-auto rounded-t-[22px] border-t border-white/10 bg-[#121214] p-3 shadow-[0_-20px_40px_rgba(0,0,0,0.6)] md:hidden">
          {detail(() => setSelNo(null))}
        </div>
      )}

      <input
        ref={replaceInput}
        type="file"
        accept={ACCEPT}
        className="hidden"
        data-testid="track-replace"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file && selected) setReplacing({ t: selected, file });
        }}
      />
      {adding && <AddModal taken={taken} onClose={() => setAdding(false)} onAdd={lib.add} />}
      {asking && (
        <ConfirmModal
          isOpen
          onClose={() => setAsking(false)}
          onConfirm={async () => void (await lib.importAll())}
          title="장비에서 불러오기"
          message={"장비 USB를 잠깐 켜서 음원을 받아 와요.\n받는 동안에는 장비 종이 안 울릴 수 있어요."}
          confirmText="불러오기"
          isDestructive={false}
        />
      )}
      {replacing && (
        <ConfirmModal
          isOpen
          onClose={() => setReplacing(null)}
          onConfirm={async () => void (await lib.replace(replacing.t.no, replacing.file))}
          title="소리 바꾸기"
          message={`${replacing.t.no} ${replacing.t.name}\n${replacing.file.name}${replacing.t.uses ? `\n시보 ${replacing.t.uses}개가 이 소리로 울려요` : ""}`}
          confirmText="바꾸기"
          isDestructive={false}
        />
      )}
      {renaming && (
        <InputModal
          isOpen
          onClose={() => setRenaming(null)}
          title="이름 바꾸기"
          icon={<Pencil size={18} className="text-red-500" />}
          initialValue={renaming.name}
          confirmText="바꾸기"
          onConfirm={async (name) => {
            if (!(await lib.rename(renaming.no, name))) throw new Error();
          }}
        />
      )}
      {deleting && (
        <ConfirmModal
          isOpen
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (await lib.remove(deleting.no)) setSelNo(null);
          }}
          title="시보 음원 지우기"
          message={`${deleting.no} ${deleting.name}\n장비에서도 지워져요`}
          confirmText="지우기"
        />
      )}
    </>
  );
}
