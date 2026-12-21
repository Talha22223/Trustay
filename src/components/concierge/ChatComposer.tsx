'use client';

import { FileText, Loader2, Paperclip, Plus, Send, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { TRANSLATIONS } from '@/lib/i18n/translations';
import type { Language, MessageAttachment } from '@/types/domain';

interface ChatComposerProps {
  language: Language;
  disabled?: boolean;
  isSending: boolean;
  isUploading: boolean;
  pendingAttachments: MessageAttachment[];
  onUploadAttachment: (file: File) => Promise<void>;
  onRemoveAttachment: (storagePath: string) => void;
  onSendMessage: (content: string) => Promise<void>;
}

export function ChatComposer({
  language,
  disabled = false,
  isSending,
  isUploading,
  pendingAttachments,
  onUploadAttachment,
  onRemoveAttachment,
  onSendMessage,
}: ChatComposerProps) {
  const [text, setText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const t = TRANSLATIONS[language];

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled || isSending || isUploading) {
      return;
    }
    setText('');
    await onSendMessage(trimmed);
  }

  async function handleFileSelect(
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    await onUploadAttachment(file);
  }

  return (
    <div className="sticky bottom-0 z-20 border-t border-[#E9DEC9]/80 bg-[#FBF8F3]/95 px-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md lg:static lg:bg-white/90 lg:px-8 lg:py-4">
      <div className="lg:mx-auto lg:w-full lg:max-w-[780px]">
        {pendingAttachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {pendingAttachments.map((att) => (
              <div
                key={att.storagePath}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DFC98E] bg-[#F6ECCE]/70 ps-2.5 pe-1.5 py-1 text-[11px] font-medium text-[#1F1A14]"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#B8860B]" aria-hidden="true" />
                <span className="max-w-[160px] truncate">{att.fileName}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.storagePath)}
                  aria-label="Remove attachment"
                  className="rounded-full p-0.5 text-[#665B4C] hover:bg-white/70 hover:text-[#1F1A14]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2 lg:gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            onChange={handleFileSelect}
            className="hidden"
            aria-label={t.attachTooltip}
          />

          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => fileInputRef.current?.click()}
            title={t.attachTooltip}
            aria-label={t.attachTooltip}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E9DEC9] bg-white text-[#1F1A14] shadow-xs transition hover:border-[#C59B27] hover:text-[#B8860B] disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#B8860B]" aria-hidden="true" />
            ) : (
              <Plus className="h-5 w-5 stroke-[2]" aria-hidden="true" />
            )}
          </button>

          <div className="relative flex flex-1 items-center rounded-full border border-[#E9DEC9] bg-white ps-4 pe-1.5 py-1.5 shadow-xs focus-within:border-[#C59B27] focus-within:ring-2 focus-within:ring-[#C59B27]/20">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={disabled || isSending}
              placeholder={isUploading ? t.uploading : t.composerPlaceholder}
              className="w-full bg-transparent text-start text-sm text-[#1F1A14] placeholder:text-[#8E816F] focus:outline-none disabled:opacity-60"
            />

            {pendingAttachments.length > 0 && (
              <Paperclip
                className="me-1.5 h-4 w-4 shrink-0 text-[#B8860B]"
                aria-hidden="true"
              />
            )}

            <button
              type="submit"
              disabled={disabled || isSending || isUploading || !text.trim()}
              aria-label={t.sendLabel}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#C59B27] to-[#B8860B] text-white shadow-sm shadow-[#B8860B]/30 transition hover:brightness-105 active:scale-95 disabled:opacity-45"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send
                  className="h-4 w-4 rtl:-scale-x-100"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
