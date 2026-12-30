"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Loader2, MonitorOff, Music, Pencil, Play, Square, Volume2 } from "lucide-react";
import { Bell, AudioFile, DayType } from "@/types/time";
import NeonButton from "@/components/common/NeonButton";
import { cn } from "@/lib/utils";
import Select from "@/components/common/Select";
import { TimePicker } from "@/components/common/DateTimePicker";
import { toast } from "@/components/common/Toast";
import { getApiBase } from "@/lib/apiBase";
import { DAY_LABEL, WEEKDAYS } from "@/constants/days";
import { audioKey } from "./bellUtils";
import DeviceGroupPicker from "./DeviceGroupPicker";
import { DEFAULT_DEVICE_GROUP, deviceMatch, hasPcBackup } from "@/constants/deviceBell";
import { useDeviceBell } from "@/hooks/useDeviceBell";
import { useMe } from "@/hooks/useMe";
import { deviceSource, usePlayWindow } from "@/hooks/usePlayNow";

interface BellEditorProps {
  /** 고칠 시보 (새 시보면 null) */
  bell: Bell | null;
  /** 예전 PC 시보의 음악 이름을 장비 음원에서 찾을 때 쓴다 */
  audioFiles: AudioFile[];
  /** 울리는 요일 처음 값. null 이면 요일 줄을 숨긴다 (특별 P) */
  initialDays: DayType[] | null;
  onSave: (bell: Bell, days: DayType[] | null) => void;
  onDelete?: () => void;
  className?: string;
}

/** 시보 하나 편집 (장비로 울린다. 예전 PC 시보도 여기서 저장하면 장비로 바뀐다) — 저장·지우기는 화면 안에서만 바뀌고, 적용하기로 서버에 보낸다 */
export default function BellEditor({ bell, audioFiles, initialDays, onSave, onDelete, className }: BellEditorProps) {
  const [label, setLabel] = useState(bell?.label ?? "");
  const [time, setTime] = useState(bell?.time ?? "");
  const [days, setDays] = useState<DayType[]>(initialDays ?? []);
  const { info: device } = useDeviceBell();
  const { canOperate } = useMe();
  const old = bell && bell.ringBy !== "device" ? bell : null;
  const match = old && deviceMatch(old, audioFiles.find((f) => audioKey(f.url) === audioKey(old.audioFile))?.name, device);
  const [pickedGroup, setDeviceGroup] = useState<number | undefined>(bell ? bell.deviceGroup : DEFAULT_DEVICE_GROUP);
  const [pickedTrack, setDeviceTrack] = useState(bell?.deviceTrack);
  const deviceGroup = pickedGroup ?? match?.group;
  const deviceTrack = pickedTrack ?? match?.track ?? "";
  // 서버의 사본도 장소의 스피커도 없을 때 PC 가 대신 쓰는 값 — 예전에 고른 것을 그대로 남긴다
  const kept = { audioFile: bell ? audioKey(bell.audioFile) || "none" : "none", speakers: bell?.speakers ?? [], volume: bell?.volume ?? 100 };
  const [previewing, setPreviewing] = useState<"idle" | "loading" | "playing">("idle");
  const previewRef = useRef<HTMLAudioElement | null>(null);
  const labelRef = useRef<HTMLInputElement>(null);

  const stopPreview = () => {
    const a = previewRef.current;
    previewRef.current = null;
    if (a) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    setPreviewing("idle");
  };

  // 서버에 받아 둔 장비 음원을 이 기기에서만 튼다 (스피커는 안 켠다)
  const togglePreview = () => {
    if (previewing !== "idle") return stopPreview();
    const a = new Audio(`${getApiBase()}/time/device/tracks/${deviceTrack}/audio`);
    previewRef.current = a;
    setPreviewing("loading");
    a.onplaying = () => previewRef.current === a && setPreviewing("playing");
    a.onended = () => previewRef.current === a && stopPreview();
    const fail = () => {
      if (previewRef.current !== a) return;
      stopPreview();
      toast.error("아직 소리를 받지 못한 음원이에요");
    };
    a.onerror = fail;
    a.play().catch(fail);
  };

  // 다른 시보로 바꾸거나 창을 닫으면 미리 듣기를 멈춘다
  useEffect(() => () => stopPreview(), []);

  // 새 시보는 이름부터
  useEffect(() => {
    if (!bell && window.matchMedia("(min-width: 768px)").matches) labelRef.current?.focus();
  }, [bell]);

  const handleSave = () => {
    // 시간이 비었거나 형식이 틀리면 서버가 거부한다 (재등록 중 기존 시보까지 사라지는 것 방지)
    if (!label.trim()) return toast.error("시보 이름을 넣어 주세요");
    if (!/^\d{1,2}:\d{2}$/.test(time)) return toast.error("울릴 시간을 골라 주세요");
    if (initialDays && !bell && days.length === 0) return toast.error("울리는 요일을 골라 주세요");
    if (!deviceGroup) return toast.error("장소를 골라 주세요");
    if (!deviceTrack) return toast.error("음원을 골라 주세요");
    onSave(
      { id: bell?.id || Date.now().toString(36), label: label.trim(), time, ...kept, ringBy: "device", deviceGroup, deviceTrack },
      initialDays ? WEEKDAYS.filter((d) => days.includes(d)) : null,
    );
  };

  // 장비에서 지워진 음원을 쓰는 옛 시보 — 비어 보이지 않게 번호라도 보여 준다
  const trackOptions =
    deviceTrack && device.tracks.length > 0 && !device.tracks.some((t) => t.no === deviceTrack)
      ? [{ no: deviceTrack, name: "장비에 없음" }, ...device.tracks]
      : device.tracks;

  // 이 시보의 음원을 이 시보의 장소에 지금 — 고르고 저장하지 않은 값 그대로
  const playTrack = device.tracks.find((t) => t.no === deviceTrack && t.audio);
  const openPlay = () => {
    if (!playTrack) return;
    stopPreview();
    usePlayWindow.getState().open({
      source: deviceSource(playTrack.no),
      title: playTrack.name,
      audioUrl: `${getApiBase()}/time/device/tracks/${playTrack.no}/audio`,
      targets: device.groups.find((g) => g.no === deviceGroup)?.speakers ?? [],
    });
  };

  const previewButton = (
    <button
      type="button"
      data-tour="time.editor.preview"
      onClick={togglePreview}
      disabled={!deviceTrack}
      aria-label={previewing === "idle" ? "미리 듣기" : "멈추기"}
      title={previewing === "idle" ? "미리 듣기" : "멈추기"}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border transition-colors disabled:cursor-not-allowed disabled:opacity-35 md:h-10 md:w-10",
        previewing !== "idle" ? "border-white bg-white text-[#0b0b0d]" : "border-white/[0.12] text-white/70 hover:text-white",
      )}
    >
      {previewing === "loading" ? (
        <Loader2 size={14} className="animate-spin" />
      ) : previewing === "playing" ? (
        <Square size={11} fill="currentColor" />
      ) : (
        <Play size={12} fill="currentColor" />
      )}
    </button>
  );

  return (
    <div data-tour="time.editor" className={cn("flex min-h-0 flex-col gap-3", className)}>
      <label className="flex min-w-0 items-center gap-2.5">
        <input
          ref={labelRef}
          data-tour="time.editor.label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="시보 이름"
          maxLength={40}
          className="min-w-[5ch] max-w-full bg-transparent font-mbc text-[22px] text-white outline-none placeholder:text-white/30 max-md:flex-1"
          style={{ fieldSizing: "content" } as CSSProperties}
        />
        <Pencil size={15} className="shrink-0 cursor-text text-white/40" aria-hidden />
      </label>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <TimePicker
          tour="time.editor.time"
          value={time}
          onChange={setTime}
          startNow
          aria-label="울릴 시간"
          className="h-11 w-full border-white/10 bg-[#0c0d0f] font-orbitron text-[15px] font-semibold sm:w-[150px] md:h-10"
        />
        {initialDays && (
          <div data-tour="time.editor.days" className="flex flex-1 gap-[5px] sm:flex-none" role="group" aria-label="울리는 요일">
            {WEEKDAYS.map((d) => {
              const on = days.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}
                  className={cn(
                    "flex h-11 min-w-0 flex-1 items-center justify-center rounded-[9px] border font-mbc text-[13.5px] transition-colors sm:w-9 sm:flex-none md:h-[34px]",
                    on ? "border-white bg-white text-[#0b0b0d]" : "border-white/[0.12] text-white/50 hover:text-white",
                  )}
                >
                  {DAY_LABEL[d]}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Music size={13} className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-white/40" />
          <Select
            tour="time.editor.device-track"
            value={deviceTrack}
            onChange={(v) => {
              stopPreview();
              setDeviceTrack(v);
            }}
            placeholder="음원 고르기"
            aria-label="장비 음원"
            options={trackOptions.map((t) => ({
              value: t.no,
              textValue: `${t.no} ${t.name}`,
              label: (
                <span className="flex items-center gap-2.5">
                  <span className="font-orbitron text-[12px] font-semibold tabular-nums text-white/45">{t.no}</span>
                  <span>{t.name}</span>
                </span>
              ),
            }))}
            className="h-11 w-full rounded-xl border-white/10 bg-[#0c0d0f] pl-8 pr-3 text-[14px] md:h-10"
          />
        </div>
        {previewButton}
        {canOperate && (
          <NeonButton tone="white" data-tour="time.editor.play" disabled={!playTrack} onClick={openPlay} icon={<Volume2 />} className="shrink-0 px-3.5 md:h-10">
            지금 재생
          </NeonButton>
        )}
      </div>

      {!!deviceGroup && !!deviceTrack && !hasPcBackup({ ...kept, deviceGroup, deviceTrack }, device) && (
        <span className="-mt-1 flex items-center gap-1.5 pl-1 font-pretendard text-[12.5px] font-medium text-white/40">
          <MonitorOff size={13} strokeWidth={2} className="shrink-0" />
          PC로 대신 못 울려요
        </span>
      )}

      <DeviceGroupPicker groups={device.groups} value={deviceGroup} onChange={setDeviceGroup} />
      <div className="max-md:hidden md:flex-1" />

      <div className="flex gap-2.5">
        {bell && onDelete && (
          <NeonButton tone="white" data-tour="time.editor.delete" onClick={onDelete} className="h-12 min-w-[132px] shrink-0 md:h-11">
            지우기
          </NeonButton>
        )}
        <NeonButton data-tour="time.editor.save" onClick={handleSave} className="h-12 flex-1 md:h-11">
          {bell ? "저장" : "추가"}
        </NeonButton>
      </div>
    </div>
  );
}
