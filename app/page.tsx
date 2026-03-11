"use client";

import { useState, useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { processTextIntoSegments, Segment } from "./lib/textProcessing";
import { ocrWithOcrSpace, ocrWithTesseract } from "./lib/ocr";
import { useAudioPlayer } from "./hooks/useAudioPlayer";
import Header from "./components/Header";
import ApiKeySetup from "./components/ApiKeySetup";
import UploadZone from "./components/UploadZone";
import TextViewer from "./components/TextViewer";
import AudioControls from "./components/AudioControls";
import EmptyState from "./components/EmptyState";

export default function Home() {
  // API keys
  const [ocrKey, setOcrKey] = useState("");
  const [ttsKey, setTtsKey] = useState("");
  const [speechifyKey, setSpeechifyKey] = useState("");
  const [keysLoaded, setKeysLoaded] = useState(false);

  // Files
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);

  // Processing
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState("");
  const [error, setError] = useState("");
  const [segments, setSegments] = useState<Segment[]>([]);

  // Skip toggles
  const [skipCitations, setSkipCitations] = useState(true);
  const [skipFootnotes, setSkipFootnotes] = useState(false);

  // Audio player
  const player = useAudioPlayer(segments, ttsKey, speechifyKey, skipCitations, skipFootnotes);

  // Derived
  const playable = segments.filter((s) => {
    if (s.type === "citation" && skipCitations) return false;
    if (s.type === "footnote" && skipFootnotes) return false;
    return true;
  });
  const currentSegId = playable[player.currentIndex]?.id;

  // Load keys from sessionStorage on mount
  useEffect(() => {
    const savedOcr = sessionStorage.getItem("ocrspace_api_key");
    const savedTts = sessionStorage.getItem("elevenlabs_api_key");
    const savedSpeechify = sessionStorage.getItem("speechify_api_key");
    if (savedOcr) setOcrKey(savedOcr);
    if (savedTts) setTtsKey(savedTts);
    if (savedSpeechify) setSpeechifyKey(savedSpeechify);
    if (savedOcr || savedTts || savedSpeechify) setKeysLoaded(true);
  }, []);

  // Key management
  const saveOcrKey = (key: string) => {
    setOcrKey(key);
    sessionStorage.setItem("ocrspace_api_key", key);
  };
  const saveTtsKey = (key: string) => {
    setTtsKey(key);
    sessionStorage.setItem("elevenlabs_api_key", key);
  };
  const removeOcrKey = () => {
    setOcrKey("");
    sessionStorage.removeItem("ocrspace_api_key");
  };
  const removeTtsKey = () => {
    setTtsKey("");
    sessionStorage.removeItem("elevenlabs_api_key");
  };
  const saveSpeechifyKey = (key: string) => {
    setSpeechifyKey(key);
    sessionStorage.setItem("speechify_api_key", key);
  };
  const removeSpeechifyKey = () => {
    setSpeechifyKey("");
    sessionStorage.removeItem("speechify_api_key");
  };

  // File handling
  const handleFilesSelected = (images: File[]) => {
    setFiles(images);
    setPreviews(images.map((f) => URL.createObjectURL(f)));
    setError("");
  };
  const clearFiles = () => {
    setFiles([]);
    setPreviews([]);
  };

  // OCR processing
  const processPages = async () => {
    if (!files.length) return;
    setError("");
    setIsProcessing(true);
    const allSegments: Segment[] = [];

    for (let i = 0; i < files.length; i++) {
      try {
        let rawText: string;
        if (ocrKey) {
          rawText = await ocrWithOcrSpace(files[i], ocrKey, (s) => setProcessingStatus(s));
        } else {
          rawText = await ocrWithTesseract(files[i], (s) => setProcessingStatus(s));
        }
        setProcessingStatus(`Page ${i + 1} done. Processing text...`);
        allSegments.push(...processTextIntoSegments(rawText));
      } catch {
        if (ocrKey) {
          setProcessingStatus(`OCR.space failed for page ${i + 1}, trying offline OCR...`);
          try {
            const rawText = await ocrWithTesseract(files[i], (s) => setProcessingStatus(s));
            allSegments.push(...processTextIntoSegments(rawText));
            continue;
          } catch {
            setError(`Failed to process page ${i + 1}`);
          }
        } else {
          setError(`Failed to process page ${i + 1}`);
        }
        setIsProcessing(false);
        return;
      }
    }

    setSegments(allSegments);
    player.setCurrentIndex(0);
    setIsProcessing(false);
    setProcessingStatus("");
  };

  return (
    <div className="min-h-screen">
      {/* Background */}
      <div className="fixed inset-0 bg-gradient-to-br from-[#0f0a1a] via-[#130e20] to-[#0d0818] -z-10" />
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-[radial-gradient(ellipse,rgba(139,92,246,0.08),transparent_70%)] -z-10" />

      <div className="max-w-6xl mx-auto px-4 py-8">
        <Header />

        <ApiKeySetup
          ocrKey={ocrKey}
          ttsKey={ttsKey}
          speechifyKey={speechifyKey}
          onSaveOcrKey={saveOcrKey}
          onSaveTtsKey={saveTtsKey}
          onSaveSpeechifyKey={saveSpeechifyKey}
          onRemoveOcrKey={removeOcrKey}
          onRemoveTtsKey={removeTtsKey}
          onRemoveSpeechifyKey={removeSpeechifyKey}
          defaultOpen={!keysLoaded}
        />

        <UploadZone
          files={files}
          previews={previews}
          isProcessing={isProcessing}
          processingStatus={processingStatus}
          onFilesSelected={handleFilesSelected}
          onClear={clearFiles}
          onProcess={processPages}
        />

        {/* Error */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-3 animate-fade-in">
            <AlertCircle className="w-4 h-4 text-[var(--color-error)] mt-0.5 flex-shrink-0" />
            <p className="text-sm text-[var(--color-error)]">{error}</p>
          </div>
        )}

        {/* Main Content */}
        {segments.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
            <TextViewer
              segments={segments}
              playableSegments={playable}
              currentSegId={currentSegId}
              isPlaying={player.isPlaying}
              skipCitations={skipCitations}
              skipFootnotes={skipFootnotes}
              wordTimings={player.wordTimings}
              activeWordIndex={player.activeWordIndex}
            />
            <AudioControls
              isPlaying={player.isPlaying}
              isLoadingAudio={player.isLoadingAudio}
              playerError={player.playerError}
              currentIndex={player.currentIndex}
              playableCount={playable.length}
              speed={player.speed}
              voices={player.voices}
              selectedVoice={player.selectedVoice}
              skipCitations={skipCitations}
              skipFootnotes={skipFootnotes}
              ttsMode={player.ttsMode}
              onTogglePlay={player.togglePlay}
              onStop={player.stopPlayback}
              onSkip={player.skip}
              onSpeedChange={player.setSpeed}
              onVoiceChange={player.setSelectedVoice}
              onToggleCitations={() => setSkipCitations((v) => !v)}
              onToggleFootnotes={() => setSkipFootnotes((v) => !v)}
            />
          </div>
        )}

        {/* Empty state */}
        {segments.length === 0 && !isProcessing && <EmptyState />}

        {/* Footer */}
        <footer className="mt-12 text-center text-xs text-[var(--color-muted)] opacity-50">
          Hearsay &mdash; Built with love for law students
        </footer>
      </div>
    </div>
  );
}
