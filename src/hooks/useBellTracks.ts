import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DeviceTracksInfo } from "@/constants/deviceBell";
import { toast } from "@/components/common/Toast";
import { getApiBase } from "@/lib/apiBase";
import { del, failure, post, request } from "@/lib/http";
import { DEVICE_BELL_KEY } from "./useDeviceBell";

const KEY = ["time", "device-tracks"] as const;
const URL = "/time/device/tracks";

/** 장비 안 시보 음원 — 목록은 서버가 들고 있고, 바꾸는 일은 서버가 뒤에서 장비 USB 를 켜서 한다 */
export function useBellTracks() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: KEY,
    queryFn: () => request<DeviceTracksInfo>(URL),
    refetchInterval: (query) => (query.state.data?.job ? 1_000 : 15_000),
  });
  const info = q.data;

  // 작업이 끝나면 결과를 한 번 알리고, 시보 화면의 음원 목록도 새로 읽는다
  const working = useRef(false);
  const job = !!info?.job;
  const last = info?.last;
  useEffect(() => {
    if (job) working.current = true;
    else if (working.current) {
      working.current = false;
      if (last) (last.ok ? toast.success : toast.error)(last.message);
      void qc.invalidateQueries({ queryKey: DEVICE_BELL_KEY });
    }
  }, [job, last, qc]);

  /** 일을 맡긴다 — 시작하지 못하면 까닭을 알리고 false */
  const run = useCallback(
    async (start: () => Promise<DeviceTracksInfo>) => {
      try {
        const next = await start();
        if (next.job) working.current = true;
        qc.setQueryData(KEY, next);
        return true;
      } catch (e) {
        toast.error((e as Error).message);
        return false;
      }
    },
    [qc],
  );

  const send = async (method: "POST" | "PUT", path: string, fields: Record<string, string | File>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    const res = await fetch(`${getApiBase()}${path}`, { method, body: form });
    if (!res.ok) throw await failure(res);
    return (await res.json()) as DeviceTracksInfo;
  };

  return {
    info,
    failed: q.isError,
    importAll: () => run(() => post(`${URL}/import`)),
    add: (no: string, name: string, file: File) => run(() => send("POST", URL, { no, name, file })),
    replace: (no: string, file: File) => run(() => send("PUT", `${URL}/${no}`, { file })),
    rename: (no: string, name: string) => run(() => send("PUT", `${URL}/${no}`, { name })),
    remove: (no: string) => run(() => del(`${URL}/${no}`)),
    usbOff: () => run(() => post("/time/device/usb/off")),
  };
}

export const trackAudioUrl = (no: string, version: number | null) =>
  `${getApiBase()}${URL}/${no}/audio?v=${version ?? 0}`;
