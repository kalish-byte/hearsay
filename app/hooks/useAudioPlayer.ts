"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { Segment } from "../lib/textProcessing";

// ==================== TYPES ====================

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface Voice {
  id: string;
  name: string;
}

export interface AudioPlayerState {
  isPlaying: boolean;
  currentIndex: number;
  speed: number;
  isLoadingAudio: boolean;
  playerError: string;
  voices: Voice[];
  selectedVoice: string;
  wordTimings: WordTiming[];
  activeWordIndex: number;
}

export interface AudioPlayerActions {
  togglePlay: () => void;
  stopPlayback: () => void;
  skip: (dir: number) => void;
  setSpeed: (speed: number) => void;
  setSelectedVoice: (voiceId: string) => void;
  setCurrentIndex: (index: number) => void;
}

// ==================== CONSTANTS ====================

const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";

const TTS_VOICE_SETTINGS = {
  stability: 0.5,
  similarity_boost: 0.75,
  style: 0.0,
  use_speaker_boost: true,
};

// ==================== HOOK ====================

export function useAudioPlayer(
  segments: Segment[],
  ttsKey: string,
  skipCitations: boolean,
  skipFootnotes: boolean,
): AudioPlayerState & AudioPlayerActions {
  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [speed, setSpeed] = useState(1.0);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [playerError, setPlayerError] = useState("");

  // Word-level highlighting
  const [wordTimings, setWordTimings] = useState<WordTiming[]>([]);
  const [activeWordIndex, setActiveWordIndex] = useState(-1);
  const wordTimingsRef = useRef<WordTiming[]>([]);
  const animFrameRef = useRef<number>(0);

  // Voices
  const [voices, setVoices] = useState<Voice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState(DEFAULT_VOICE_ID);

  // Refs for async callback safety
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isPlayingRef = useRef(false);
  const isStoppedRef = useRef(false);
  const speedRef = useRef(1.0);
  const selectedVoiceRef = useRef(DEFAULT_VOICE_ID);

  // Keep refs in sync with state
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { selectedVoiceRef.current = selectedVoice; }, [selectedVoice]);
  useEffect(() => { wordTimingsRef.current = wordTimings; }, [wordTimings]);

  // Sync playback rate when speed changes mid-play
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  // Load voices when TTS key changes
  useEffect(() => {
    if (!ttsKey) return;
    fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": ttsKey },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.voices) {
          setVoices(
            data.voices.map(
              (v: { voice_id: string; name: string; labels?: { accent?: string } }) => ({
                id: v.voice_id,
                name: v.name + (v.labels?.accent ? ` (${v.labels.accent})` : ""),
              }),
            ),
          );
        }
      })
      .catch(() => {});
  }, [ttsKey]);

  // ---- Helpers ----

  const getPlayable = useCallback(
    () =>
      segments.filter((s) => {
        if (s.type === "citation" && skipCitations) return false;
        if (s.type === "footnote" && skipFootnotes) return false;
        return true;
      }),
    [segments, skipCitations, skipFootnotes],
  );

  // ---- Word tracking animation loop ----

  const startWordTracking = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    const tick = () => {
      const audio = audioRef.current;
      const timings = wordTimingsRef.current;
      if (audio && timings.length > 0 && !audio.paused) {
        const t = audio.currentTime;
        let idx = -1;
        for (let i = 0; i < timings.length; i++) {
          if (t >= timings[i].start && t <= timings[i].end + 0.05) {
            idx = i;
          }
        }
        if (idx === -1) {
          for (let i = 0; i < timings.length; i++) {
            if (t < timings[i].start) {
              idx = Math.max(0, i - 1);
              break;
            }
          }
        }
        if (idx >= 0) setActiveWordIndex(idx);
      }
      animFrameRef.current = requestAnimationFrame(tick);
    };
    animFrameRef.current = requestAnimationFrame(tick);
  }, []);

  const stopWordTracking = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    setActiveWordIndex(-1);
    setWordTimings([]);
  }, []);

  // ---- Core playback ----

  const playSegment = useCallback(
    async (index: number) => {
      const playable = getPlayable();
      if (index >= playable.length || isStoppedRef.current) {
        setIsPlaying(false);
        isStoppedRef.current = false;
        stopWordTracking();
        return;
      }
      if (!ttsKey) {
        setPlayerError("Please save your ElevenLabs API key first.");
        setIsPlaying(false);
        return;
      }

      setCurrentIndex(index);
      setIsLoadingAudio(true);
      setPlayerError("");
      stopWordTracking();

      try {
        const seg = playable[index];

        const res = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${selectedVoiceRef.current}/with-timestamps`,
          {
            method: "POST",
            headers: {
              "xi-api-key": ttsKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              text: seg.text,
              model_id: "eleven_multilingual_v2",
              voice_settings: TTS_VOICE_SETTINGS,
            }),
          },
        );

        if (!res.ok) throw new Error(`TTS failed (${res.status})`);

        const data = await res.json();

        // Decode audio
        const binary = atob(data.audio_base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: "audio/mpeg" });
        const url = URL.createObjectURL(blob);

        // Build word timings from character-level alignment
        const newWordTimings: WordTiming[] = [];
        const alignment = data.alignment;
        if (alignment?.characters) {
          const chars: string[] = alignment.characters;
          const starts: number[] = alignment.character_start_times_seconds;
          const ends: number[] = alignment.character_end_times_seconds;

          let currentWord = "";
          let wordStart = -1;
          let wordEnd = -1;

          for (let i = 0; i < chars.length; i++) {
            const char = chars[i];
            if (char === " " || char === "\n" || char === "\t") {
              if (currentWord) {
                newWordTimings.push({ word: currentWord, start: wordStart, end: wordEnd });
                currentWord = "";
                wordStart = -1;
              }
            } else {
              if (wordStart === -1) wordStart = starts[i];
              currentWord += char;
              wordEnd = ends[i];
            }
          }
          if (currentWord) {
            newWordTimings.push({ word: currentWord, start: wordStart, end: wordEnd });
          }
        }

        // Cleanup previous audio
        if (audioRef.current) {
          audioRef.current.pause();
          URL.revokeObjectURL(audioRef.current.src);
        }

        setWordTimings(newWordTimings);
        setActiveWordIndex(0);

        const audio = new Audio(url);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;
        setIsLoadingAudio(false);

        audio.onended = () => {
          URL.revokeObjectURL(url);
          stopWordTracking();
          if (!isStoppedRef.current && isPlayingRef.current) {
            playSegment(index + 1);
          }
        };
        audio.onerror = () => {
          setPlayerError("Audio playback error");
          setIsPlaying(false);
          stopWordTracking();
        };

        await audio.play();
        startWordTracking();
      } catch (err) {
        setIsLoadingAudio(false);
        setPlayerError(`${err}`);
        setIsPlaying(false);
        stopWordTracking();
      }
    },
    [getPlayable, ttsKey, stopWordTracking, startWordTracking],
  );

  // ---- Public actions ----

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      audioRef.current?.pause();
      cancelAnimationFrame(animFrameRef.current);
      setIsPlaying(false);
    } else {
      isStoppedRef.current = false;
      setIsPlaying(true);
      if (audioRef.current && audioRef.current.paused && audioRef.current.currentTime > 0) {
        audioRef.current.play();
        startWordTracking();
      } else {
        playSegment(currentIndex);
      }
    }
  }, [isPlaying, currentIndex, playSegment, startWordTracking]);

  const stopPlayback = useCallback(() => {
    isStoppedRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      URL.revokeObjectURL(audioRef.current.src);
      audioRef.current = null;
    }
    setIsPlaying(false);
    setCurrentIndex(0);
    setIsLoadingAudio(false);
    stopWordTracking();
  }, [stopWordTracking]);

  const skip = useCallback(
    (dir: number) => {
      if (audioRef.current) {
        audioRef.current.pause();
        URL.revokeObjectURL(audioRef.current.src);
        audioRef.current = null;
      }
      const playable = getPlayable();
      const next = Math.max(0, Math.min(currentIndex + dir, playable.length - 1));
      setCurrentIndex(next);
      if (isPlayingRef.current) playSegment(next);
    },
    [currentIndex, getPlayable, playSegment],
  );

  return {
    // State
    isPlaying,
    currentIndex,
    speed,
    isLoadingAudio,
    playerError,
    voices,
    selectedVoice,
    wordTimings,
    activeWordIndex,
    // Actions
    togglePlay,
    stopPlayback,
    skip,
    setSpeed,
    setSelectedVoice,
    setCurrentIndex,
  };
}
