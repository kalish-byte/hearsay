"use client";

import { Sparkles } from "lucide-react";

export default function Header() {
  return (
    <header className="text-center mb-10 animate-fade-in">
      <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] mb-4">
        <Sparkles className="w-3.5 h-3.5 text-[var(--color-accent)]" />
        <span className="text-xs font-medium text-[var(--color-muted)]">AI-Powered Legal Text Reader</span>
      </div>
      <h1 className="text-4xl font-bold bg-gradient-to-r from-white via-[var(--color-accent-light)] to-[var(--color-accent)] bg-clip-text text-transparent mb-3">
        Law Textbook TTS
      </h1>
      <p className="text-[var(--color-muted)] text-lg">
        Upload textbook pages, skip the citations, listen to what matters
      </p>
    </header>
  );
}
