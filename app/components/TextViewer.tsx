"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import type { Segment } from "../lib/textProcessing";
import type { WordTiming } from "../hooks/useAudioPlayer";

interface TextViewerProps {
  segments: Segment[];
  playableSegments: Segment[];
  currentSegId: string | undefined;
  isPlaying: boolean;
  skipCitations: boolean;
  skipFootnotes: boolean;
  wordTimings: WordTiming[];
  activeWordIndex: number;
}

export default function TextViewer({
  segments,
  playableSegments,
  currentSegId,
  isPlaying,
  skipCitations,
  skipFootnotes,
  wordTimings,
  activeWordIndex,
}: TextViewerProps) {
  const [copied, setCopied] = useState(false);

  const citCount = segments.filter((s) => s.type === "citation").length;
  const fnCount = segments.filter((s) => s.type === "footnote").length;

  const copyText = () => {
    const text = playableSegments.map((s) => s.text).join("\n\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="lg:col-span-2">
      <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Extracted Text</h2>
          <div className="flex items-center gap-2">
            {citCount > 0 && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                {citCount} citation{citCount !== 1 ? "s" : ""}
              </span>
            )}
            {fnCount > 0 && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                {fnCount} footnote{fnCount !== 1 ? "s" : ""}
              </span>
            )}
            <button
              onClick={copyText}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-[var(--color-background)] hover:bg-[var(--color-surface-hover)] text-[var(--color-muted)] transition-colors"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        <div className="max-h-[600px] overflow-y-auto space-y-2 pr-2 text-[15px] leading-relaxed">
          {segments.map((seg) => {
            const isSkipped =
              (seg.type === "citation" && skipCitations) ||
              (seg.type === "footnote" && skipFootnotes);
            const isActive = seg.id === currentSegId && isPlaying;
            const showWordHighlight = isActive && wordTimings.length > 0;

            const baseClass =
              seg.type === "heading"
                ? "text-lg font-bold mt-4 mb-2 text-[var(--color-accent-light)]"
                : seg.type === "citation"
                  ? "segment-citation block my-1"
                  : seg.type === "footnote"
                    ? "segment-footnote block my-1"
                    : "mb-3";

            return (
              <div
                key={seg.id}
                id={seg.id}
                className={`${baseClass} ${isSkipped ? "segment-skipped" : ""} ${isActive ? "segment-active" : ""} transition-all duration-200`}
              >
                {showWordHighlight
                  ? wordTimings.map((w, i) => (
                      <span
                        key={i}
                        className={`word-span ${i === activeWordIndex ? "word-active" : ""}`}
                      >
                        {w.word}{" "}
                      </span>
                    ))
                  : seg.text}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
