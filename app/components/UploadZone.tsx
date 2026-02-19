"use client";

import { useRef, useCallback } from "react";
import { Upload, Loader2 } from "lucide-react";

interface UploadZoneProps {
  files: File[];
  previews: string[];
  isProcessing: boolean;
  processingStatus: string;
  onFilesSelected: (files: File[]) => void;
  onClear: () => void;
  onProcess: () => void;
}

export default function UploadZone({
  files,
  previews,
  isProcessing,
  processingStatus,
  onFilesSelected,
  onClear,
  onProcess,
}: UploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    (fileList: FileList | File[]) => {
      const images = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
      if (images.length) onFilesSelected(images);
    },
    [onFilesSelected],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.currentTarget.classList.remove("drop-zone-active");
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles],
  );

  return (
    <>
      {/* Drop zone */}
      <div className="mb-8 animate-fade-in" style={{ animationDelay: "0.2s" }}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.currentTarget.classList.add("drop-zone-active");
          }}
          onDragLeave={(e) => e.currentTarget.classList.remove("drop-zone-active")}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-[var(--color-border)] rounded-2xl p-10 text-center cursor-pointer hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-glow)] transition-all duration-300"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => e.target.files && handleFiles(e.target.files)}
          />
          <Upload className="w-10 h-10 text-[var(--color-accent)] mx-auto mb-3 opacity-60" />
          <p className="text-lg font-medium mb-1">Drop textbook photos here</p>
          <p className="text-sm text-[var(--color-muted)]">or click to browse &mdash; JPEG, PNG, WebP</p>
        </div>
      </div>

      {/* Previews & process button */}
      {files.length > 0 && (
        <div className="mb-8 animate-fade-in">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-[var(--color-muted)]">
              {files.length} page{files.length > 1 ? "s" : ""} selected
            </span>
            <button onClick={onClear} className="text-xs text-[var(--color-error)] hover:underline">
              Clear
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 mb-4">
            {previews.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`Page ${i + 1}`}
                className="h-28 rounded-lg border border-[var(--color-border)] flex-shrink-0 opacity-80 hover:opacity-100 transition-opacity"
              />
            ))}
          </div>
          <button
            onClick={onProcess}
            disabled={isProcessing}
            className="w-full py-3 rounded-xl font-medium text-white bg-gradient-to-r from-[var(--color-accent)] to-purple-500 hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                {processingStatus || "Processing..."}
              </span>
            ) : (
              "Process pages"
            )}
          </button>
        </div>
      )}
    </>
  );
}
