"use client";

import { useEffect, type FormEvent, type ReactNode } from "react";
import { ArrowRight, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import Portal from "./Portal";

/** 어디에서 어디로 옮기나 */
export interface ModalFlow {
  from: { icon: LucideIcon; label: string };
  to: { icon: LucideIcon; label: string };
}

const End = ({ icon: Icon, label }: ModalFlow["from"]) => (
  <div className="flex w-[84px] flex-col items-center gap-3">
    <Icon size={44} strokeWidth={1.3} className="text-white" aria-hidden />
    <span className="whitespace-nowrap font-mbc text-[14px] leading-none text-white/70">{label}</span>
  </div>
);

/** 창 위쪽 그림 — 옮기는 일이면 두 곳과 화살표, 아니면 아이콘 하나 */
export function ModalArt({ icon: Icon, flow, danger }: { icon?: LucideIcon; flow?: ModalFlow; danger?: boolean }) {
  if (!Icon && !flow) return null;
  return (
    <div
      className={cn(
        "flex items-center justify-center gap-3 border-b border-white/[0.07] bg-[radial-gradient(120%_120%_at_50%_0%,rgba(255,59,59,0.14),transparent_65%)]",
        flow ? "h-[164px]" : "h-[120px]",
      )}
    >
      {flow ? (
        <>
          <End {...flow.from} />
          <div className="mb-7 flex items-center" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="modal-flow mr-1.5 h-[3px] w-4 rounded-full bg-[#FF3B3B]" style={{ animationDelay: `${i * 0.16}s` }} />
            ))}
            <ArrowRight size={18} className="-ml-1 text-[#FF3B3B]" />
          </div>
          <End {...flow.to} />
        </>
      ) : (
        Icon && <Icon size={46} strokeWidth={1.3} aria-hidden className={danger ? "text-[#FF4A43] drop-shadow-[0_0_14px_rgba(255,59,59,0.5)]" : "text-white"} />
      )}
    </div>
  );
}

interface ModalShellProps {
  title: string;
  onClose: () => void;
  art?: ReactNode;
  /** 있으면 form 으로 그린다 (엔터로 보내기) */
  onSubmit?: (e: FormEvent) => void;
  children: ReactNode;
}

/** 확인·이름 넣기 같은 작은 창의 틀 — 위에 그림, 가운데 제목 */
export default function ModalShell({ title, onClose, art, onSubmit, children }: ModalShellProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // 뒤에 열린 창까지 같이 닫히지 않게
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const Box = onSubmit ? "form" : "div";
  return (
    <Portal>
      <div className="fixed inset-0 z-[950] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
        <div className="absolute inset-0" onClick={onClose} />
        <Box
          role="dialog"
          aria-modal
          aria-label={title}
          onSubmit={onSubmit}
          className="relative max-h-full w-full max-w-[440px] overflow-y-auto rounded-[24px] border border-white/[0.09] bg-[#121214] shadow-[0_30px_80px_rgba(0,0,0,0.7)] duration-200 animate-in fade-in zoom-in-95 [scrollbar-width:none]"
        >
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white md:h-9 md:w-9"
          >
            <X size={19} />
          </button>
          {art}
          <div className={cn("px-6 pb-6 md:px-7 md:pb-7", art ? "pt-6" : "pt-8")}>
            <h2 className={cn("text-balance break-words text-center font-mbc text-[23px] leading-[1.25] text-white", !art && "px-8")}>{title}</h2>
            {children}
          </div>
        </Box>
      </div>
    </Portal>
  );
}
