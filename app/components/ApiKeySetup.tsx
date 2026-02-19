"use client";

import { useState } from "react";
import { Settings2, ChevronDown, CheckCircle2, Eye, EyeOff } from "lucide-react";

interface ApiKeySetupProps {
  ocrKey: string;
  ttsKey: string;
  onSaveOcrKey: (key: string) => void;
  onSaveTtsKey: (key: string) => void;
  onRemoveOcrKey: () => void;
  onRemoveTtsKey: () => void;
  defaultOpen?: boolean;
}

function KeyCard({
  label,
  linkText,
  linkHref,
  savedKey,
  onSave,
  onRemove,
}: {
  label: string;
  linkText: string;
  linkHref: string;
  savedKey: string;
  onSave: (key: string) => void;
  onRemove: () => void;
}) {
  const [input, setInput] = useState("");
  const [showKey, setShowKey] = useState(false);

  const handleSave = () => {
    if (!input.trim()) return;
    onSave(input.trim());
    setInput("");
  };

  return (
    <div className="bg-[var(--color-surface)] rounded-xl border border-[var(--color-border)] p-5">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold">{label}</h3>
        {savedKey ? (
          <span className="flex items-center gap-1 text-xs text-[var(--color-success)]">
            <CheckCircle2 className="w-3 h-3" /> Connected
          </span>
        ) : (
          <a href={linkHref} target="_blank" className="text-xs text-[var(--color-accent)] hover:underline">
            {linkText}
          </a>
        )}
      </div>
      {savedKey ? (
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--color-muted)]">Key saved for this session</span>
          <button onClick={onRemove} className="text-xs text-[var(--color-error)] hover:underline">
            Remove
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type={showKey ? "text" : "password"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
              placeholder="Paste key here"
              className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[var(--color-accent)] pr-8"
            />
            <button
              onClick={() => setShowKey(!showKey)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-muted)]"
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-[var(--color-accent)] text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}

export default function ApiKeySetup({
  ocrKey,
  ttsKey,
  onSaveOcrKey,
  onSaveTtsKey,
  onRemoveOcrKey,
  onRemoveTtsKey,
  defaultOpen = true,
}: ApiKeySetupProps) {
  const [showSetup, setShowSetup] = useState(defaultOpen);

  return (
    <div className="mb-8 animate-fade-in" style={{ animationDelay: "0.1s" }}>
      <button
        onClick={() => setShowSetup(!showSetup)}
        className="flex items-center gap-2 text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-foreground)] transition-colors mb-3"
      >
        <Settings2 className="w-4 h-4" />
        API Keys
        <ChevronDown className={`w-4 h-4 transition-transform ${showSetup ? "rotate-180" : ""}`} />
        {ocrKey && ttsKey && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-success)]" />}
      </button>

      {showSetup && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <KeyCard
            label="OCR.space API Key"
            linkText="Get free key"
            linkHref="https://ocr.space/ocrapi"
            savedKey={ocrKey}
            onSave={onSaveOcrKey}
            onRemove={onRemoveOcrKey}
          />
          <KeyCard
            label="ElevenLabs API Key"
            linkText="Get key"
            linkHref="https://elevenlabs.io"
            savedKey={ttsKey}
            onSave={onSaveTtsKey}
            onRemove={onRemoveTtsKey}
          />
        </div>
      )}
    </div>
  );
}
