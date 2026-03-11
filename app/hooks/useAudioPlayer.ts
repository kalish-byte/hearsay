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
  source: "browser" | "elevenlabs" | "speechify";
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
  ttsMode: "browser" | "elevenlabs" | "speechify";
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
  speechifyKey: string,
  skipCitations: boolean,
  skipFootnotes: boolean,
): AudioPlayerState & AudioPlayerActions {
  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [speed, setSpeed] = useState(1.0);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [playerError, setPlayerError] = useState("");

  // Word-level highlighting (ElevenLabs only)
  const [wordTimings, setWordTimings] = useState<WordTiming[]>([]);
  const [activeWordIndex, setActiveWordIndex] = useState(-1);
  const wordTimingsRef = useRef<WordTiming[]>([]);
  const animFrameRef = useRef<number>(0);

  // Voices (combined browser + ElevenLabs + Speechify)
  const [browserVoices, setBrowserVoices] = useState<Voice[]>([]);
  const [elevenVoices, setElevenVoices] = useState<Voice[]>([]);
  const [speechifyVoices, setSpeechifyVoices] = useState<Voice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState("");

  // Derived TTS mode: Speechify > ElevenLabs > Browser
  const ttsMode: "browser" | "elevenlabs" | "speechify" = speechifyKey
    ? "speechify"
    : ttsKey
      ? "elevenlabs"
      : "browser";
  const voices =
    ttsMode === "speechify"
      ? speechifyVoices
      : ttsMode === "elevenlabs"
        ? elevenVoices
        : browserVoices;

  // Refs for async callback safety
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const isPlayingRef = useRef(false);
  const isStoppedRef = useRef(false);
  const speedRef = useRef(1.0);
  const selectedVoiceRef = useRef("");
  const ttsModeRef = useRef<"browser" | "elevenlabs" | "speechify">("browser");

  // Keep refs in sync with state
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { selectedVoiceRef.current = selectedVoice; }, [selectedVoice]);
  useEffect(() => { wordTimingsRef.current = wordTimings; }, [wordTimings]);
  useEffect(() => { ttsModeRef.current = ttsMode; }, [ttsMode]);

  // Sync playback rate when speed changes mid-play
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
    // For Web Speech API, we can't change rate mid-utterance, but it'll apply on next segment
  }, [speed]);

  // ---- Load browser voices (Web Speech API) ----
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const loadVoices = () => {
      const synth = window.speechSynthesis;
      const available = synth.getVoices();
      if (available.length === 0) return;

      // Prefer English voices, put high-quality ones first
      const english = available
        .filter((v) => v.lang.startsWith("en"))
        .sort((a, b) => {
          // Prefer local/premium voices
          if (a.localService && !b.localService) return -1;
          if (!a.localService && b.localService) return 1;
          return a.name.localeCompare(b.name);
        });

      const mapped: Voice[] = english.map((v) => ({
        id: `browser:${v.name}`,
        name: `${v.name}`,
        source: "browser" as const,
      }));

      setBrowserVoices(mapped);

      // Auto-select a good default voice if none selected
      if (!selectedVoiceRef.current || selectedVoiceRef.current === "") {
        // Try to find a nice default
        const preferred = english.find(
          (v) =>
            v.name.includes("Samantha") ||
            v.name.includes("Daniel") ||
            v.name.includes("Google") ||
            v.name.includes("Enhanced") ||
            v.name.includes("Premium"),
        );
        const defaultVoice = preferred || english[0];
        if (defaultVoice) {
          setSelectedVoice(`browser:${defaultVoice.name}`);
        }
      }
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // ---- Load ElevenLabs voices when TTS key changes ----
  useEffect(() => {
    if (!ttsKey) {
      setElevenVoices([]);
      return;
    }
    fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": ttsKey },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.voices) {
          const mapped: Voice[] = data.voices.map(
            (v: { voice_id: string; name: string; labels?: { accent?: string } }) => ({
              id: `eleven:${v.voice_id}`,
              name: v.name + (v.labels?.accent ? ` (${v.labels.accent})` : ""),
              source: "elevenlabs" as const,
            }),
          );
          setElevenVoices(mapped);
          // Auto-select first ElevenLabs voice
          if (mapped.length > 0) {
            setSelectedVoice(mapped[0].id);
          }
        }
      })
      .catch(() => {});
  }, [ttsKey]);

  // ---- Load Speechify voices when key changes ----
  useEffect(() => {
    if (!speechifyKey) {
      setSpeechifyVoices([]);
      return;
    }
    // Speechify voices endpoint
    fetch("https://api.sws.speechify.com/v1/voices", {
      headers: { Authorization: `Bearer ${speechifyKey}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data)) {
          const mapped: Voice[] = data
            .filter((v: { type?: string }) => v.type !== "clone" && v.type !== "personal")
            .map((v: { id: string; display_name?: string; name?: string }) => ({
              id: `speechify:${v.id}`,
              name: v.display_name || v.name || v.id,
              source: "speechify" as const,
            }));
          setSpeechifyVoices(mapped);
          if (mapped.length > 0) {
            setSelectedVoice(mapped[0].id);
          }
        }
      })
      .catch(() => {
        // If voices endpoint fails, provide some default Speechify voices
        const defaults: Voice[] = [
          { id: "speechify:george", name: "George", source: "speechify" },
          { id: "speechify:henry", name: "Henry", source: "speechify" },
          { id: "speechify:mrbeast", name: "MrBeast", source: "speechify" },
          { id: "speechify:snoop", name: "Snoop Dogg", source: "speechify" },
          { id: "speechify:cliff", name: "Cliff", source: "speechify" },
          { id: "speechify:carly", name: "Carly", source: "speechify" },
          { id: "speechify:kristy", name: "Kristy", source: "speechify" },
        ];
        setSpeechifyVoices(defaults);
        setSelectedVoice(defaults[0].id);
      });
  }, [speechifyKey]);

  // When switching modes (key removed), fall back to appropriate voice
  useEffect(() => {
    if (ttsMode === "browser" && (selectedVoice.startsWith("eleven:") || selectedVoice.startsWith("speechify:"))) {
      if (browserVoices.length > 0) {
        setSelectedVoice(browserVoices[0].id);
      }
    }
    if (ttsMode === "elevenlabs" && selectedVoice.startsWith("speechify:")) {
      if (elevenVoices.length > 0) {
        setSelectedVoice(elevenVoices[0].id);
      }
    }
  }, [ttsMode, selectedVoice, browserVoices, elevenVoices]);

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

  // ---- Word tracking animation loop (ElevenLabs only) ----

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

  // ---- Cleanup helpers ----

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      URL.revokeObjectURL(audioRef.current.src);
      audioRef.current = null;
    }
    if (utteranceRef.current) {
      window.speechSynthesis?.cancel();
      utteranceRef.current = null;
    }
  }, []);

  // ---- Browser TTS playback ----

  const playSegmentBrowser = useCallback(
    (index: number) => {
      const playable = getPlayable();
      if (index >= playable.length || isStoppedRef.current) {
        setIsPlaying(false);
        isStoppedRef.current = false;
        return;
      }

      const synth = window.speechSynthesis;
      if (!synth) {
        setPlayerError("Your browser doesn't support text-to-speech.");
        setIsPlaying(false);
        return;
      }

      setCurrentIndex(index);
      setPlayerError("");
      stopWordTracking();

      // Cancel any ongoing speech
      synth.cancel();

      const seg = playable[index];
      const utterance = new SpeechSynthesisUtterance(seg.text);
      utterance.rate = speedRef.current;

      // Find the selected browser voice
      const voiceName = selectedVoiceRef.current.replace("browser:", "");
      const available = synth.getVoices();
      const voice = available.find((v) => v.name === voiceName);
      if (voice) utterance.voice = voice;

      utterance.onend = () => {
        if (!isStoppedRef.current && isPlayingRef.current) {
          playSegmentBrowser(index + 1);
        }
      };
      utterance.onerror = (e) => {
        if (e.error === "canceled" || e.error === "interrupted") return;
        setPlayerError(`Speech error: ${e.error}`);
        setIsPlaying(false);
      };

      utteranceRef.current = utterance;
      synth.speak(utterance);
    },
    [getPlayable, stopWordTracking],
  );

  // ---- ElevenLabs TTS playback ----

  const playSegmentElevenLabs = useCallback(
    async (index: number) => {
      const playable = getPlayable();
      if (index >= playable.length || isStoppedRef.current) {
        setIsPlaying(false);
        isStoppedRef.current = false;
        stopWordTracking();
        return;
      }

      setCurrentIndex(index);
      setIsLoadingAudio(true);
      setPlayerError("");
      stopWordTracking();

      try {
        const seg = playable[index];
        const voiceId = selectedVoiceRef.current.replace("eleven:", "");

        const res = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`,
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

        // Build word timings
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

        cleanupAudio();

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
            playSegmentElevenLabs(index + 1);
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
    [getPlayable, ttsKey, stopWordTracking, startWordTracking, cleanupAudio],
  );

  // ---- Speechify TTS playback ----

  const playSegmentSpeechify = useCallback(
    async (index: number) => {
      const playable = getPlayable();
      if (index >= playable.length || isStoppedRef.current) {
        setIsPlaying(false);
        isStoppedRef.current = false;
        stopWordTracking();
        return;
      }

      setCurrentIndex(index);
      setIsLoadingAudio(true);
      setPlayerError("");
      stopWordTracking();

      try {
        const seg = playable[index];
        const voiceId = selectedVoiceRef.current.replace("speechify:", "");

        const res = await fetch("https://api.sws.speechify.com/v1/audio/speech", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${speechifyKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            input: `<speak>${seg.text}</speak>`,
            voice_id: voiceId,
            audio_format: "mp3",
          }),
        });

        if (!res.ok) throw new Error(`Speechify TTS failed (${res.status})`);

        const data = await res.json();

        // Decode audio from base64
        const binary = atob(data.audio_data);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: "audio/mpeg" });
        const url = URL.createObjectURL(blob);

        // Build word timings from speech_marks if available
        const newWordTimings: WordTiming[] = [];
        if (data.speech_marks?.chunks) {
          for (const chunk of data.speech_marks.chunks) {
            if (chunk.value && chunk.value.trim()) {
              newWordTimings.push({
                word: chunk.value,
                start: (chunk.start_time || 0) / 1000,
                end: (chunk.end_time || 0) / 1000,
              });
            }
          }
        }

        cleanupAudio();

        if (newWordTimings.length > 0) {
          setWordTimings(newWordTimings);
          setActiveWordIndex(0);
        }

        const audio = new Audio(url);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;
        setIsLoadingAudio(false);

        audio.onended = () => {
          URL.revokeObjectURL(url);
          stopWordTracking();
          if (!isStoppedRef.current && isPlayingRef.current) {
            playSegmentSpeechify(index + 1);
          }
        };
        audio.onerror = () => {
          setPlayerError("Audio playback error");
          setIsPlaying(false);
          stopWordTracking();
        };

        await audio.play();
        if (newWordTimings.length > 0) startWordTracking();
      } catch (err) {
        setIsLoadingAudio(false);
        setPlayerError(`${err}`);
        setIsPlaying(false);
        stopWordTracking();
      }
    },
    [getPlayable, speechifyKey, stopWordTracking, startWordTracking, cleanupAudio],
  );

  // ---- Unified playSegment dispatcher ----

  const playSegment = useCallback(
    (index: number) => {
      if (ttsModeRef.current === "speechify") {
        playSegmentSpeechify(index);
      } else if (ttsModeRef.current === "elevenlabs") {
        playSegmentElevenLabs(index);
      } else {
        playSegmentBrowser(index);
      }
    },
    [playSegmentSpeechify, playSegmentElevenLabs, playSegmentBrowser],
  );

  // ---- Public actions ----

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      // Pause
      if (ttsModeRef.current === "browser") {
        window.speechSynthesis?.pause();
      } else {
        // Both ElevenLabs and Speechify use audioRef
        audioRef.current?.pause();
        cancelAnimationFrame(animFrameRef.current);
      }
      setIsPlaying(false);
    } else {
      // Resume or start
      isStoppedRef.current = false;
      setIsPlaying(true);

      if (ttsModeRef.current === "browser") {
        const synth = window.speechSynthesis;
        if (synth?.paused) {
          synth.resume();
        } else {
          playSegment(currentIndex);
        }
      } else {
        // Both ElevenLabs and Speechify use audioRef
        if (audioRef.current && audioRef.current.paused && audioRef.current.currentTime > 0) {
          audioRef.current.play();
          startWordTracking();
        } else {
          playSegment(currentIndex);
        }
      }
    }
  }, [isPlaying, currentIndex, playSegment, startWordTracking]);

  const stopPlayback = useCallback(() => {
    isStoppedRef.current = true;
    cleanupAudio();
    setIsPlaying(false);
    setCurrentIndex(0);
    setIsLoadingAudio(false);
    stopWordTracking();
  }, [stopWordTracking, cleanupAudio]);

  const skip = useCallback(
    (dir: number) => {
      cleanupAudio();
      const playable = getPlayable();
      const next = Math.max(0, Math.min(currentIndex + dir, playable.length - 1));
      setCurrentIndex(next);
      if (isPlayingRef.current) playSegment(next);
    },
    [currentIndex, getPlayable, playSegment, cleanupAudio],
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
    ttsMode,
    // Actions
    togglePlay,
    stopPlayback,
    skip,
    setSpeed,
    setSelectedVoice,
    setCurrentIndex,
  };
}
