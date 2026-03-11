"use client";

import { Upload, BookOpen, Headphones } from "lucide-react";

const FEATURES = [
  {
    icon: Upload,
    title: "Upload Photos",
    description: "Drop your textbook page photos into the upload zone",
  },
  {
    icon: BookOpen,
    title: "AI Reads It",
    description: "Built-in OCR extracts text and identifies citations & footnotes",
  },
  {
    icon: Headphones,
    title: "Listen & Learn",
    description: "Your browser reads aloud — skip citations, adjust speed. Upgrade to ElevenLabs for premium voices",
  },
];

export default function EmptyState() {
  return (
    <div
      className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-10 animate-fade-in"
      style={{ animationDelay: "0.3s" }}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <div key={title} className="space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[var(--color-accent-glow)] border border-[var(--color-accent)]/20 flex items-center justify-center mx-auto">
              <Icon className="w-5 h-5 text-[var(--color-accent)]" />
            </div>
            <h3 className="font-semibold">{title}</h3>
            <p className="text-sm text-[var(--color-muted)]">{description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
