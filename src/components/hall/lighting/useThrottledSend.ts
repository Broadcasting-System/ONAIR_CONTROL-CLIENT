import { useRef } from "react";

/** 조명 값 보내기 간격 — 페이더와 같다 */
export const SEND_INTERVAL_MS = 150;

/** 끄는 동안은 띄엄띄엄, force 면 (누른 순간·놓을 때) 바로 보낸다 */
export function useThrottledSend<T>(onSend: (v: T) => void) {
  const last = useRef(0);
  return (v: T, force = false) => {
    const now = Date.now();
    if (force || now - last.current >= SEND_INTERVAL_MS) {
      last.current = now;
      onSend(v);
    }
  };
}
