"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Plus, Power, Square } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import NeonButton from "@/components/common/NeonButton";
import { Panel } from "@/components/hall/HallControls";
import type { useLighting } from "@/hooks/useLighting";
import { usePersistentState } from "@/hooks/usePersistentState";
import { musicLightApi } from "@/lib/autoAudioApi";
import { colorToWheel, pointHex, wheelToColor, type WheelPoint } from "@/lib/colorWheel";
import { cn } from "@/lib/utils";
import {
  COLOR_PRESETS,
  lightColor,
  presetOf,
  type ColorPreset,
  type EffectKind,
  type Fixture,
  type LightColor,
  type LightingState,
} from "@/types/lighting";
import BrightnessSlider from "./BrightnessSlider";
import ColorWheel from "./ColorWheel";
import {
  EFFECT_NAMES,
  EFFECT_SECONDS,
  EffectHead,
  EffectKeys,
  FLASHING,
  GHOST,
  HOLD_SECONDS,
} from "./EffectControls";

const ALL = "all";
const DEFAULT_SECONDS = 10;
// 음악 조명 설정을 못 읽었을 때 빠르기 상한 (방송 기준)
const DEFAULT_MAX_RATE = 3;

type Lighting = ReturnType<typeof useLighting>;

const hasWhite = (f: Fixture) => f.channels.includes("w");
const sameColor = (a?: LightColor, b?: LightColor) =>
  (["r", "g", "b", "w", "a", "uv"] as const).every((k) => (a?.[k] ?? 0) === (b?.[k] ?? 0));
// 견본 색이 흰·호박 LED 를 쓰면 (전구·흰색·호박) 바퀴 위에 점을 찍지 않는다
const usesExtra = (p: ColorPreset | null) => !!p && ((p.value.w ?? 0) > 0 || (p.value.a ?? 0) > 0);

/** 지금 색이 바퀴에서 어디인지 (못 찍으면 null) */
function wheelPointOf(f: Fixture | undefined): WheelPoint | null {
  if (!f?.hasColor) return null;
  if (usesExtra(presetOf(f.value.color))) return null;
  return colorToWheel(f.value.color, hasWhite(f));
}

/** 화면에 보일 조명 색 — 바퀴로 만든 색은 바퀴 색 그대로 */
function shownColor(f: Fixture): string {
  const p = wheelPointOf(f);
  return p && !presetOf(f.value.color) ? pointHex(p) : lightColor(f);
}

/** 1초마다 다시 그려 남은 시간을 센다 (효과가 돌 때만) */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** 조작 탭 — 왼쪽 색 바퀴·견본, 오른쪽 밝기·효과·장면·암전 */
export default function LightConsole({
  hallId,
  state,
  lighting,
  canControl,
  connected,
  isAdmin,
}: {
  hallId: string;
  state: LightingState;
  lighting: Lighting;
  /** 잠금이 풀리고 조작 권한이 있다 */
  canControl: boolean;
  connected: boolean;
  isAdmin: boolean;
}) {
  const fixtures = state.fixtures;
  const many = fixtures.length > 1;
  const operable = canControl && connected;

  // 고른 조명 — 공간마다 이 기기에 기억한다
  const [pick, setPick] = usePersistentState<string | null>(`onair.lighting.pick.${hallId}`, null);
  const all = many && pick === ALL;
  const selected = all ? undefined : (fixtures.find((f) => f.id === pick) ?? fixtures[0]);
  const targets = all ? fixtures : selected ? [selected] : [];
  const colorTargets = targets.filter((f) => f.hasColor);
  const canColor = colorTargets.length > 0;

  // 전체면 색 LED 가 모두 같은 색일 때만 그 색을 보인다
  const ref = colorTargets[0];
  const oneColor =
    ref && colorTargets.every((f) => sameColor(f.value.color, ref.value.color)) ? ref : undefined;
  const point = wheelPointOf(oneColor);
  const preset = oneColor ? presetOf(oneColor.value.color) : null;
  const color = targets[0] ? shownColor(oneColor ?? targets[0]) : "#3a3b40";
  const intensity = Math.max(0, ...targets.map((f) => f.value.intensity));

  // 효과 — 옛 서버면 effect 키가 없다
  const hasEffects = "effect" in state;
  const now = useNow(!!state.effect);
  const left = state.effect ? Math.max(0, state.effect.endsAt - now / 1000) : 0;
  const effect = state.effect && left > 0 ? state.effect : null;

  const music = useQuery({
    queryKey: ["musicLight", hallId],
    queryFn: () => musicLightApi.state(hallId),
    enabled: hasEffects,
    refetchInterval: 15000,
  });
  const settings = music.data?.settings;
  const allowStrobe = settings?.allowStrobe ?? false;
  const maxRate = settings?.maxFlashPerSec ?? DEFAULT_MAX_RATE;
  const [seconds, setSeconds] = usePersistentState<number>(
    `onair.lighting.fxSeconds.${hallId}`,
    DEFAULT_SECONDS,
  );
  // 빠르기를 안 골랐으면 설정 상한
  const [savedRate, setRate] = usePersistentState<number | null>(
    `onair.lighting.fxRate.${hallId}`,
    null,
  );
  const rate = Math.max(1, Math.min(maxRate, savedRate ?? maxRate));
  const fxSeconds = (EFFECT_SECONDS as readonly number[]).includes(seconds)
    ? seconds
    : DEFAULT_SECONDS;

  const blackout = state.blackout;
  const dimmerOnly = !canColor;

  // 장면 저장 (관리자)
  const [saving, setSaving] = useState(false);
  const [sceneName, setSceneName] = useState("");
  const [sceneFade, setSceneFade] = useState(2);

  const sendColor = (p: WheelPoint) => {
    if (!all && selected)
      return lighting.setColor(selected.id, wheelToColor(p, hasWhite(selected)));
    // 전체 — 흰 LED 가 있는 조명과 없는 조명은 값이 다르다
    const withW = colorTargets.filter(hasWhite).map((f) => f.id);
    const noW = colorTargets.filter((f) => !hasWhite(f)).map((f) => f.id);
    if (withW.length) lighting.set({ fixtures: withW, color: wheelToColor(p, true) });
    if (noW.length) lighting.set({ fixtures: noW, color: wheelToColor(p, false) });
  };
  const sendPreset = (p: ColorPreset) => {
    const c = { ...p.value, uv: 0 };
    if (all) lighting.setAllColor(c);
    else if (selected) lighting.setColor(selected.id, c);
  };
  const sendIntensity = (v: number) => {
    if (all) lighting.set({ intensity: v });
    else if (selected) lighting.setIntensity(selected.id, v);
  };
  const runEffect = (kind: EffectKind, secs = fxSeconds) =>
    lighting.startEffect({
      kind,
      seconds: secs,
      ...(FLASHING.includes(kind) ? { rate } : {}),
      ...(many && selected ? { fixtures: [selected.id] } : {}),
    });

  const label = all
    ? `DMX ALL · 조명 ${fixtures.length}대`
    : selected
      ? `DMX ${String(selected.address).padStart(3, "0")} · ${selected.name}`
      : "";
  const big = blackout
    ? "암전"
    : effect
      ? `${EFFECT_NAMES[effect.kind]} ${Math.ceil(left)}초`
      : `${intensity}%`;

  const stopButton = effect && (
    <button
      type="button"
      disabled={!operable}
      onClick={lighting.stopEffect}
      className={cn(GHOST, "h-11 text-[15px]")}
    >
      <Square size={14} fill="currentColor" strokeWidth={0} aria-hidden />
      멈추기
    </button>
  );

  const masterButton = state.master !== 100 && (
    <button
      data-tour="lighting.master"
      type="button"
      disabled={!operable}
      onClick={() => lighting.setMaster(100)}
      className={cn(GHOST, "h-9 shrink-0 tabular-nums max-md:h-11")}
    >
      전체 밝기 {state.master}%
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      {many && (
        <div
          data-tour="lighting.picker"
          className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1"
        >
          {[
            { id: ALL, name: "전체", dot: "#3a3b40" },
            ...fixtures.map((f) => ({ id: f.id, name: f.name, dot: shownColor(f) })),
          ].map((k) => {
            const on = k.id === ALL ? all : !all && selected?.id === k.id;
            return (
              <button
                key={k.id}
                type="button"
                aria-pressed={on}
                onClick={() => setPick(k.id)}
                className={cn(
                  "flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 font-pretendard text-[15px] font-medium transition-colors",
                  on
                    ? "border-white/60 text-white"
                    : "border-white/10 text-white/60 hover:text-white/85",
                )}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: k.dot }}
                  aria-hidden
                />
                {k.name}
              </button>
            );
          })}
        </div>
      )}

      <Panel tour="lighting.fixtures" className="md:p-10">
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:items-center lg:gap-16">
          {/* 왼쪽 — 색 바퀴와 견본 */}
          <div
            data-tour="lighting.wheel"
            className={cn(
              "flex flex-col items-center gap-4 transition-opacity md:gap-7",
              effect && "opacity-45",
              !connected && "pointer-events-none",
            )}
          >
            <ColorWheel
              value={point}
              off={blackout || !connected || dimmerOnly}
              disabled={!operable || dimmerOnly}
              onChange={sendColor}
              className="max-w-[440px] max-md:max-w-[240px]"
            />
            <div className="flex w-full justify-between md:w-auto md:flex-wrap md:justify-center md:gap-3">
              {COLOR_PRESETS.map((p) => {
                const on = !dimmerOnly && preset?.name === p.name;
                const dim = blackout || !connected || dimmerOnly;
                return (
                  <button
                    key={p.name}
                    type="button"
                    aria-label={p.name}
                    aria-pressed={on}
                    title={p.name}
                    disabled={!operable || dimmerOnly}
                    onClick={() => sendPreset(p)}
                    className="grid h-11 min-w-0 flex-1 place-items-center disabled:cursor-not-allowed md:w-11 md:flex-none"
                  >
                    <span
                      className={cn(
                        "block h-7 w-7 rounded-full transition-opacity md:h-11 md:w-11",
                        on ? "border-2 border-white" : "border border-white/15",
                        dim && "opacity-30",
                      )}
                      style={{ background: p.swatch }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 오른쪽 — 밝기·효과·장면·암전 */}
          <div
            className={cn(
              "flex min-w-0 flex-col gap-4 md:gap-[18px]",
              !connected && "pointer-events-none opacity-45",
            )}
          >
            <div className="flex items-end justify-between gap-3 max-md:hidden">
              <div className="flex min-w-0 flex-col gap-2">
                <span className="truncate font-orbitron text-[11px] tracking-[0.2em] text-white/40">
                  {label}
                </span>
                <span
                  className={cn(
                    "whitespace-nowrap font-mbc text-[72px] leading-[1.1] tabular-nums",
                    blackout ? "text-[#FF6B6B]" : !connected ? "text-white/35" : "text-white",
                  )}
                >
                  {big}
                </span>
              </div>
              {stopButton}
            </div>

            <div className="flex items-center gap-3.5">
              <span
                className={cn(
                  "shrink-0 whitespace-nowrap font-mbc text-[30px] leading-none tabular-nums md:hidden",
                  blackout && "text-[#FF6B6B]",
                )}
              >
                {big}
              </span>
              {effect ? <div className="ml-auto md:hidden">{stopButton}</div> : null}
              <BrightnessSlider
                tour="lighting.faders"
                value={intensity}
                color={color}
                label={all ? "전체" : (selected?.name ?? "")}
                off={blackout}
                disabled={!operable}
                onChange={sendIntensity}
                className={cn("md:max-w-[500px]", effect && "max-md:hidden")}
              />
              {masterButton}
            </div>

            {hasEffects && (
              <div className="flex flex-col gap-2.5 md:mt-1 md:gap-[18px]">
                <EffectHead
                  seconds={fxSeconds}
                  rate={rate}
                  maxRate={maxRate}
                  showRate={allowStrobe}
                  onSeconds={setSeconds}
                  onRate={setRate}
                />
                <EffectKeys
                  effect={effect}
                  left={left}
                  disabled={!operable}
                  blocked={allowStrobe ? [] : FLASHING}
                  onRun={(k) => runEffect(k)}
                  onHold={() => runEffect("strobe", HOLD_SECONDS)}
                  onStop={lighting.stopEffect}
                />
              </div>
            )}

            <div
              data-tour="lighting.scenes"
              className="flex flex-col gap-2.5 md:mt-1 md:gap-[18px]"
            >
              {isAdmin && saving ? (
                <form
                  data-tour="lighting.scene-save-form"
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = sceneName.trim();
                    if (!name) return;
                    lighting.saveScene(name, sceneFade);
                    setSceneName("");
                    setSaving(false);
                  }}
                >
                  <input
                    autoFocus
                    aria-label="장면 이름"
                    value={sceneName}
                    onChange={(e) => setSceneName(e.target.value)}
                    maxLength={20}
                    placeholder="예: 조회"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#141414] px-3.5 font-pretendard text-base text-white placeholder:text-white/35 focus:border-white/30 focus:outline-none max-md:basis-full"
                  />
                  <label className="flex h-11 items-center gap-1 rounded-xl border border-white/10 bg-[#141414] pr-3 font-pretendard text-sm text-white/55 focus-within:border-white/30">
                    <input
                      type="number"
                      aria-label="바뀌는 시간"
                      min={0}
                      max={60}
                      step={0.5}
                      value={sceneFade}
                      onChange={(e) =>
                        setSceneFade(Math.max(0, Math.min(60, Number(e.target.value) || 0)))
                      }
                      className="h-full w-12 bg-transparent text-right font-orbitron text-sm text-white focus:outline-none max-md:text-base"
                    />
                    초
                  </label>
                  <NeonButton
                    type="submit"
                    icon={<Check />}
                    disabled={!sceneName.trim() || lighting.isSavingScene}
                  >
                    저장
                  </NeonButton>
                  <NeonButton tone="white" onClick={() => setSaving(false)}>
                    취소
                  </NeonButton>
                </form>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="font-pretendard text-[16px] font-bold text-white">장면</span>
                  {isAdmin && (
                    <button
                      data-tour="lighting.scene-save"
                      type="button"
                      disabled={!connected}
                      onClick={() => setSaving(true)}
                      className={cn(GHOST, "h-9 max-md:h-11")}
                    >
                      <Plus size={16} strokeWidth={1.5} aria-hidden />
                      지금 상태 저장
                    </button>
                  )}
                </div>
              )}

              {state.scenes.length === 0 ? (
                !saving && <EmptyState className="py-4">장면이 없어요</EmptyState>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {state.scenes.map((scene) => {
                    const active = state.current === scene.id;
                    return (
                      <div key={scene.id} className="group relative min-w-0">
                        <button
                          type="button"
                          disabled={!operable || lighting.isRecalling}
                          onClick={() => lighting.recallScene(scene.id)}
                          className={cn(
                            "flex h-12 w-full items-center justify-between gap-2 rounded-xl border bg-[#141416] px-4 font-mbc text-[16px] transition-colors disabled:cursor-not-allowed max-md:h-11 max-md:justify-center max-md:px-2 max-md:text-[14px]",
                            active
                              ? "border-[#FF3B3B]/60 text-white"
                              : "border-white/[0.08] text-white/75 enabled:hover:text-white",
                          )}
                        >
                          <span className="truncate">{scene.name}</span>
                          <span className="shrink-0 font-orbitron text-[11px] tracking-[0.1em] text-white/35 max-md:hidden">
                            {scene.fade ? `${scene.fade}S` : "즉시"}
                          </span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            aria-label={`${scene.name} 장면 삭제`}
                            onClick={() => lighting.deleteScene(scene.id)}
                            className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-white/20 text-xs text-white hover:bg-red-500 group-hover:flex"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              data-tour="lighting.blackout"
              type="button"
              disabled={!operable}
              aria-pressed={blackout}
              onClick={() => lighting.setBlackout(!blackout)}
              className={cn(
                "flex h-14 w-full items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] font-mbc text-[20px] transition-all disabled:cursor-not-allowed md:mt-1",
                blackout
                  ? "border-[#FF3B3B] bg-[#FF3B3B] text-white shadow-[0_0_24px_rgba(255,59,59,0.45)]"
                  : "border-[#FF3B3B]/55 text-[#FF6B6B] enabled:hover:bg-[#FF3B3B]/10",
              )}
            >
              <Power size={18} aria-hidden />
              {blackout ? "암전 풀기" : "암전"}
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
