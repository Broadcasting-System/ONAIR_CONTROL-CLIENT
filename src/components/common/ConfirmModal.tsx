"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, type LucideIcon } from "lucide-react";
import ModalShell, { ModalArt, type ModalFlow } from "./ModalShell";
import NeonButton from "./NeonButton";

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 기다렸다가 닫는다. 던지면 창을 열어 둔다 */
  onConfirm: () => unknown;
  title: string;
  message: ReactNode;
  confirmText?: string;
  cancelText?: string;
  /** 지우기·끄기처럼 되돌리기 어려운 일 — 그림이 빨갛다 */
  isDestructive?: boolean;
  icon?: LucideIcon;
  /** 옮기는 일이면 아이콘 대신 '어디에서 어디로' */
  flow?: ModalFlow;
}

export default function ConfirmModal({ isOpen, ...rest }: ConfirmModalProps) {
  return isOpen ? <Confirm {...rest} /> : null;
}

function Confirm({
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "확인",
  cancelText = "취소",
  isDestructive = true,
  icon = AlertTriangle,
  flow,
}: Omit<ConfirmModalProps, "isOpen">) {
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={title} onClose={onClose} art={<ModalArt icon={icon} flow={flow} danger={isDestructive} />}>
      <div className="mt-3 whitespace-pre-line break-words text-center font-pretendard text-[15px] leading-[1.6] text-white/65 [word-break:keep-all]">{message}</div>
      <div className="mt-7 flex gap-2.5">
        <NeonButton tone="white" onClick={onClose} className="flex-1">
          {cancelText}
        </NeonButton>
        <NeonButton autoFocus disabled={busy} onClick={handleConfirm} className="flex-1">
          {confirmText}
        </NeonButton>
      </div>
    </ModalShell>
  );
}
