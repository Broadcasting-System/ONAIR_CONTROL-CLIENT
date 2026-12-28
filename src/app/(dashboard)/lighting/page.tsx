"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import EmptyState from "@/components/common/EmptyState";
import { SERVER_DOWN } from "@/lib/serverDown";
import NeonButton from "@/components/common/NeonButton";
import PageTabs from "@/components/common/PageTabs";
import SectionHeader from "@/components/common/SectionHeader";
import { ConfigButton } from "@/components/hall/HallConfigModal";
import { HallSwitcher, LockToggle, Notice, Panel, StatusChip } from "@/components/hall/HallControls";
import LightConsole from "@/components/hall/lighting/LightConsole";
import MusicLightPanel from "@/components/hall/MusicLight";
import { useHalls } from "@/hooks/useHalls";
import { useLighting } from "@/hooks/useLighting";
import { useMe } from "@/hooks/useMe";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useTabParam } from "@/hooks/useTabParam";

// 조작 = 색 바퀴·밝기·효과·장면, 음악 조명 = MR 로 만든 조명 쇼·실시간 박자 따라가기
const TABS = ["control", "music"] as const;

export default function LightingPage() {
  const router = useRouter();
  const { halls: allHalls, isLoading: hallsLoading, isError: hallsDown } = useHalls();
  const halls = allHalls.filter((h) => h.hasLighting);
  const [hallId, setHallId] = usePersistentState<string | null>("onair.lighting.hall", null);
  // 믹서처럼 열 때마다 잠긴 상태로 시작한다 — 들어오자마자 조명이 바뀌는 일이 없게
  const [locked, setLocked] = useState(true);
  const current = halls.find((h) => h.id === hallId) ?? halls[0];
  const [tab, setTab] = useTabParam(TABS, "control");

  useEffect(() => {
    if (current && current.id !== hallId) setHallId(current.id);
  }, [current, hallId, setHallId]);

  const lighting = useLighting(current?.id ?? null);
  const { state, error } = lighting;
  const { canOperate, isAdmin } = useMe();

  const connected = !!state?.connected;
  const fixtures = state?.fixtures ?? [];

  if (!hallsLoading && halls.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <SectionHeader>조명</SectionHeader>
        <div className="flex flex-col items-center gap-2">
          <EmptyState className="pb-2">{hallsDown ? SERVER_DOWN : "조명 공간이 없어요"}</EmptyState>
          {isAdmin && !hallsDown && (
            <NeonButton tone="white" onClick={() => router.push("/lighting/setup")}>
              조명 세팅 열기
            </NeonButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 md:gap-6">
      <header className="flex flex-wrap items-center gap-3 md:gap-5">
        <SectionHeader className="mb-0 max-md:order-[-2] max-md:text-[26px]">조명</SectionHeader>
        <HallSwitcher tour="lighting.hall-select" halls={halls} value={current?.id} onChange={setHallId} />
        <PageTabs
          tour="lighting.tab"
          tabs={[
            { key: "control", label: "조작" },
            { key: "music", label: "음악 조명" },
          ]}
          value={tab}
          onChange={setTab}
          className="max-md:[&>button]:h-10 max-md:[&>button]:text-[15px]"
        />
        <div className="ml-auto flex items-center gap-2.5 max-md:contents">
          <StatusChip
            tour="lighting.status"
            tone={connected ? "good" : "off"}
            label={`${state?.driver === "mock" ? "모의 장비" : "DMX"} ${connected ? "online" : "offline"}`}
          />
          {isAdmin && <ConfigButton tour="lighting.setup" label="현장 세팅" onClick={() => router.push("/lighting/setup")} />}
          <div className="ml-auto max-md:order-[-1] md:ml-0 md:contents">
            <LockToggle tour="lighting.lock" checked={locked} onChange={setLocked} />
          </div>
          <span className="hidden max-md:order-[-1] max-md:block max-md:basis-full" aria-hidden />
        </div>
      </header>

      {error && <Notice>{error.message}</Notice>}
      {state && !connected && <Notice>조명 연결 안 됨 · {state.detail}</Notice>}
      {!canOperate && <Notice tone="info">보기 전용</Notice>}

      {tab === "music" && current && state?.configured && (
        <MusicLightPanel hallId={current.id} operable={canOperate && !locked} isAdmin={isAdmin} />
      )}

      {tab === "control" && current && state && (
        fixtures.length === 0 ? (
          <Panel tour="lighting.fixtures">
            <div className="flex flex-col items-center gap-2">
              <EmptyState className="pb-2">조명이 없어요</EmptyState>
              {isAdmin && (
                <NeonButton tone="white" onClick={() => router.push("/lighting/setup")}>
                  조명 세팅 열기
                </NeonButton>
              )}
            </div>
          </Panel>
        ) : (
          <LightConsole
            hallId={current.id}
            state={state}
            lighting={lighting}
            canControl={canOperate && !locked}
            connected={connected}
            isAdmin={isAdmin}
          />
        )
      )}
    </div>
  );
}
