"use client";

import {
  Play, Pause, Square, SkipBack, SkipForward,
  Headphones, Loader2,
} from "lucide-react";
import type { Voice } from "../hooks/useAudioPlayer";

interface AudioControlsProps {
  isPlaying: boolean;
  isLoadingAudio: boolean;
  playerError: string;
  currentIndex: number;
  playableCount: number;
  speed: number;
  voices: Voice[];
  selectedVoice: string;
  skipCitations: boolean;
  skipFootnotes: boolean;
  ttsMode: "browser" | "elevenlabs" | "speechify";
  onTogglePlay: () => void;
  onStop: () => void;
  onSkip: (dir: number) => void;
  onSpeedChange: (speed: number) => void;
  onVoiceChange: (voiceId: string) => void;
  onToggleCitations: () => void;
  onToggleFootnotes: () => void;
}

export default function AudioControls({
  isPlaying,
  isLoadingAudio,
  playerError,
  currentIndex,
  playableCount,
  speed,
  voices,
  selectedVoice,
  skipCitations,
  skipFootnotes,
  ttsMode,
  onTogglePlay,
  onStop,
  onSkip,
  onSpeedChange,
  onVoiceChange,
  onToggleCitations,
  onToggleFootnotes,
}: AudioControlsProps) {
  const progress = playableCount > 0 ? ((currentIndex + 1) / playableCount) * 100 : 0;

  return (
    <div className="lg:col-span-1">
      <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 sticky top-4 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Headphones className="w-5 h-5 text-[var(--color-accent)]" />
            Audio
          </h2>
          <span className={`px-2 py-0.5 text-xs rounded-full border ${
            ttsMode === "speechify"
              ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
              : ttsMode === "elevenlabs"
                ? "bg-purple-500/10 text-purple-400 border-purple-500/20"
                : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
          }`}>
            {ttsMode === "speechify" ? "Speechify" : ttsMode === "elevenlabs" ? "ElevenLabs" : "Browser TTS"}
          </span>
        </div>

        {/* Progress */}
        <div>
          <div className="h-1.5 bg-[var(--color-border)] rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[var(--color-accent)] to-purple-400 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-[var(--color-muted)] mt-1.5">
            <span>
              Segment {playableCount > 0 ? currentIndex + 1 : 0} / {playableCount}
            </span>
            <span>{Math.round(progress)}%</span>
          </div>
        </div>

        {/* Transport */}
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => onSkip(-1)}
            className="p-2 rounded-lg hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <SkipBack className="w-5 h-5" />
          </button>
          <button
            onClick={onTogglePlay}
            className={`p-4 rounded-full text-white transition-all ${
              isPlaying
                ? "bg-[var(--color-accent)] animate-pulse-glow"
                : "bg-gradient-to-r from-[var(--color-accent)] to-purple-500 hover:opacity-90"
            }`}
          >
            {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
          </button>
          <button
            onClick={onStop}
            className="p-2 rounded-lg hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <Square className="w-5 h-5" />
          </button>
          <button
            onClick={() => onSkip(1)}
            className="p-2 rounded-lg hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>

        {isLoadingAudio && (
          <div className="flex items-center justify-center gap-2 text-sm text-[var(--color-accent)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Generating audio...
          </div>
        )}
        {playerError && (
          <p className="text-xs text-center text-[var(--color-error)] bg-red-500/10 rounded-lg p-2">
            {playerError}
          </p>
        )}

        {/* Speed */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-sm font-medium text-[var(--color-muted)]">Speed</label>
            <span className="text-sm font-mono text-[var(--color-accent)]">{speed.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min="0.5"
            max="2.0"
            step="0.1"
            value={speed}
            onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
            className="w-full"
          />
        </div>

        {/* Voice */}
        <div>
          <label className="text-sm font-medium text-[var(--color-muted)] block mb-1.5">Voice</label>
          <select
            value={selectedVoice}
            onChange={(e) => onVoiceChange(e.target.value)}
            className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[var(--color-accent)]"
          >
            {voices.length > 0 ? (
              voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))
            ) : (
              <option value="">Loading voices...</option>
            )}
          </select>
        </div>

        {/* Skip toggles */}
        <div className="space-y-3">
          <ToggleSwitch label="Skip citations" active={skipCitations} onToggle={onToggleCitations} />
          <ToggleSwitch label="Skip footnotes" active={skipFootnotes} onToggle={onToggleFootnotes} />
        </div>
      </div>
    </div>
  );
}

function ToggleSwitch({
  label,
  active,
  onToggle,
}: {
  label: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="flex items-center justify-between cursor-pointer group">
      <span className="text-sm">{label}</span>
      <div
        onClick={onToggle}
        className={`w-10 h-5 rounded-full relative transition-colors ${
          active ? "bg-[var(--color-accent)]" : "bg-[var(--color-border)]"
        }`}
      >
        <div
          className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform shadow ${
            active ? "translate-x-5" : ""
          }`}
        />
      </div>
    </label>
  );
}
