import CueRing from "@/components/common/CueRing";
import { cn } from "@/lib/utils";

/**
 * 기다리는 동안 덮는 어두운 막 — 가운데서 로고 고리가 돈다.
 * relative 인 상자 안에 넣으면 그 상자를 모서리까지 덮는다. 금방 끝나는 일에는 깜빡이지 않게 조금 늦게 나온다.
 */
export default function LoadingVeil({ label, className }: { /** 화면 읽기 프로그램용 */ label: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn("loading-veil absolute inset-0 z-20 flex justify-center rounded-[inherit] bg-black/65 md:items-center", className)}>
      {/* 폰은 목록이 길어 상자 가운데가 화면 밖일 수 있다 — 보이는 쪽에 붙여 둔다 */}
      <CueRing size={84} className="text-white max-md:sticky max-md:top-[38dvh] max-md:mt-[120px]" />
    </div>
  );
}
