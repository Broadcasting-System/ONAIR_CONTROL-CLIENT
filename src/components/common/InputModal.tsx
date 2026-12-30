import { useState, useEffect } from "react";
import ModalShell from "./ModalShell";
import NeonButton from "./NeonButton";
import TextInput from "./TextInput";

interface InputModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (value: string) => Promise<void>;
  initialValue?: string;
  title: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
}

export default function InputModal({
  isOpen,
  onClose,
  onConfirm,
  initialValue = "",
  title,
  placeholder,
  confirmText = "확인",
  cancelText = "취소",
}: InputModalProps) {
  const [value, setValue] = useState(initialValue);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setValue(initialValue);
    }
  }, [isOpen, initialValue]);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!value.trim() || value === initialValue) {
      onClose();
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirm(value);
      onClose();
    } catch {
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={title}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        if (!isSubmitting) void handleSubmit();
      }}
    >
      <div className="mt-6">
        <TextInput value={value} onChange={setValue} placeholder={placeholder} disabled={isSubmitting} />
      </div>
      <div className="mt-6 flex gap-2.5">
        <NeonButton type="button" tone="white" onClick={onClose} disabled={isSubmitting} className="flex-1">
          {cancelText}
        </NeonButton>
        <NeonButton type="submit" disabled={isSubmitting || !value.trim() || value === initialValue} className="flex-1">
          {isSubmitting ? "처리 중" : confirmText}
        </NeonButton>
      </div>
    </ModalShell>
  );
}
