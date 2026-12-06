import type { LightColor } from "@/types/lighting";

/**
 * 색 바퀴 ↔ 조명 DMX 값.
 * 바퀴 한 점 = 색상 h(위에서 시계 방향 각도, 0~360) + 채도 s(가운데 0 → 바깥 1).
 * 밝기는 따로 (밝기 슬라이더), 바퀴 색은 늘 HSV 의 V=1.
 */

/** LED 는 값이 낮은 쪽이 사람 눈에 너무 밝게 보여서 감마를 건다. 현장에서 맞춘다 */
export const WHEEL_GAMMA = 2.0;

/** 바퀴 가운데 흰빛이 끝나는 반지름 (0~1). 여기서 채도 1, 그 바깥은 같은 색 */
export const WHEEL_SAT_RADIUS = 0.72;

export interface WheelPoint {
  /** 색상 0~360 */
  h: number;
  /** 채도 0~1 */
  s: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** HSV(h, s, 1) → 0~255 RGB */
export function hsvToRgb(h: number, s: number): [number, number, number] {
  const hh = (((h % 360) + 360) % 360) / 60;
  const ss = clamp(s, 0, 1);
  const f = (n: number) => {
    const k = (n + hh) % 6;
    return 1 - ss * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)].map((c) => Math.round(c * 255)) as [number, number, number];
}

/** 0~255 RGB → {h, s, v(0~1)} */
export function rgbToHsv(r: number, g: number, b: number): WheelPoint & { v: number } {
  const [rr, gg, bb] = [r, g, b].map((c) => clamp(c, 0, 255) / 255);
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rr) h = 60 * (((gg - bb) / d + 6) % 6);
    else if (max === gg) h = 60 * ((bb - rr) / d + 2);
    else h = 60 * ((rr - gg) / d + 4);
  }
  return { h, s: max ? d / max : 0, v: max };
}

const gamma = (c: number) => Math.round(255 * (clamp(c, 0, 255) / 255) ** WHEEL_GAMMA);
const ungamma = (c: number) => Math.round(255 * (clamp(c, 0, 255) / 255) ** (1 / WHEEL_GAMMA));

/**
 * 바퀴 점 → 조명에 보낼 색. 흰 채널이 있는 조명이면 셋이 같이 켜진 만큼을 흰 LED 로 옮긴다.
 * 호박·자외선은 늘 0 (바퀴로는 안 쓴다).
 */
export function wheelToColor(p: WheelPoint, hasWhite: boolean): Required<LightColor> {
  let [r, g, b] = hsvToRgb(p.h, p.s).map(gamma);
  let w = 0;
  if (hasWhite) {
    w = Math.min(r, g, b);
    r -= w;
    g -= w;
    b -= w;
  }
  return { r, g, b, w, a: 0, uv: 0 };
}

/**
 * 조명의 지금 색 → 바퀴 점. 바퀴로 만들 수 없는 색(호박·자외선이 켜졌거나, 흰 LED 를 더하면 넘치거나,
 * 셋 다 낮아서 V=1 이 아닌 색)이면 null.
 */
export function colorToWheel(
  color: LightColor | undefined | null,
  hasWhite: boolean,
): WheelPoint | null {
  if (!color) return null;
  if ((color.a ?? 0) > 0 || (color.uv ?? 0) > 0) return null;
  const w = hasWhite ? (color.w ?? 0) : 0;
  const rgb = [color.r ?? 0, color.g ?? 0, color.b ?? 0].map((c) => c + w);
  if (rgb.some((c) => c > 255)) return null;
  const [r, g, b] = rgb.map(ungamma);
  const hsv = rgbToHsv(r, g, b);
  // 바퀴 색은 가장 센 채널이 늘 255 — 반올림 오차만 봐준다
  if (hsv.v < 250 / 255) return null;
  return { h: hsv.h, s: hsv.s };
}

/** 바퀴 안 위치(가운데 기준 -1~1, 위가 -y) → 점 */
export function pointFromXY(x: number, y: number): WheelPoint {
  const d = Math.hypot(x, y);
  const h = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
  return { h, s: clamp(d / WHEEL_SAT_RADIUS, 0, 1) };
}

/** 점 → 바퀴 안 위치 (가운데 기준 -1~1) */
export function xyFromPoint(p: WheelPoint): { x: number; y: number } {
  const d = clamp(p.s, 0, 1) * WHEEL_SAT_RADIUS;
  const rad = (p.h * Math.PI) / 180;
  return { x: d * Math.sin(rad), y: -d * Math.cos(rad) };
}

/** 화면에 그릴 바퀴 점의 색 (#rrggbb, 감마 없이 보이는 그대로) */
export function pointHex(p: WheelPoint): string {
  return `#${hsvToRgb(p.h, p.s)
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")}`;
}
