/**
 * OCR utilities for extracting text from document images
 * Supports OCR.space API (primary) and Tesseract.js (fallback)
 */

// ==================== TYPES ====================

/**
 * Callback for OCR status updates
 */
export type OnStatusCallback = (status: string) => void;

/**
 * Tesseract.js is loaded via CDN script tag
 * Declare it on window since it's not an npm package in this setup
 */
declare global {
  interface Window {
    Tesseract: {
      recognize: (
        image: File | Blob,
        language: string,
        options?: {
          logger?: (message: {
            status: string;
            progress?: number;
          }) => void;
        }
      ) => Promise<{
        data: {
          text: string;
        };
      }>;
    };
  }
}

// ==================== IMAGE COMPRESSION ====================

/**
 * Compress images to under 950KB for OCR.space free tier.
 * Handles large dimensions and progressively reduces quality.
 *
 * @param file - The image file to compress
 * @param maxSizeKB - Maximum file size in KB (default: 950 for OCR.space free tier)
 * @returns Promise resolving to compressed File
 */
export async function compressImage(
  file: File,
  maxSizeKB: number = 950
): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);

      const canvas = document.createElement('canvas');
      let { width, height } = img;

      // Scale down large images (keep text readable but reduce file size)
      const maxDim = 2500;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to get canvas context');

      ctx.drawImage(img, 0, 0, width, height);

      // Try progressively lower quality until under maxSizeKB
      let quality = 0.85;

      const tryCompress = (): void => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }

            if (blob.size > maxSizeKB * 1024 && quality > 0.3) {
              quality -= 0.1;

              // Also scale down more if quality alone isn't enough
              if (quality <= 0.5 && width > 1500) {
                const scale = 0.8;
                width = Math.round(width * scale);
                height = Math.round(height * scale);
                canvas.width = width;
                canvas.height = height;
                ctx.drawImage(img, 0, 0, width, height);
              }

              tryCompress();
            } else {
              const compressed = new File([blob], file.name.replace(/\.\w+$/, '.jpg'), {
                type: 'image/jpeg',
              });
              resolve(compressed);
            }
          },
          'image/jpeg',
          quality
        );
      };

      tryCompress();
    };

    img.src = url;
  });
}

// ==================== OCR.SPACE ====================

/**
 * Extract text from image using OCR.space API.
 *
 * @param file - Image file to process
 * @param ocrKey - OCR.space API key
 * @param onStatus - Callback for status updates
 * @returns Promise resolving to extracted text
 */
export async function ocrWithOcrSpace(
  file: File,
  ocrKey: string,
  onStatus: OnStatusCallback
): Promise<string> {
  onStatus('Compressing image for OCR.space...');

  // Compress if file is over 950KB (OCR.space free limit is 1MB)
  let processFile = file;
  if (file.size > 950 * 1024) {
    processFile = await compressImage(file);
    const originalSizeKB = Math.round(file.size / 1024);
    const compressedSizeKB = Math.round(processFile.size / 1024);
    onStatus(`Compressed ${originalSizeKB}KB → ${compressedSizeKB}KB. Sending to OCR.space...`);
  } else {
    onStatus('Sending to OCR.space...');
  }

  const formData = new FormData();
  formData.append('file', processFile);
  formData.append('apikey', ocrKey);
  formData.append('language', 'eng');
  formData.append('isOverlayRequired', 'false');
  formData.append('OCREngine', '2'); // Engine 2 is better for dense document text
  formData.append('scale', 'true'); // Upscale for better recognition
  formData.append('isTable', 'false');
  formData.append('filetype', processFile.type === 'image/png' ? 'PNG' : 'JPG');

  const res = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    throw new Error(`OCR.space HTTP error: ${res.status}`);
  }

  const data = (await res.json()) as {
    IsErroredOnProcessing: boolean;
    ErrorMessage?: string[];
    ParsedResults?: Array<{
      ParsedText: string;
    }>;
  };

  if (data.IsErroredOnProcessing) {
    const errMsg = data.ErrorMessage?.join(', ') || 'Unknown OCR error';
    throw new Error(`OCR.space error: ${errMsg}`);
  }

  if (!data.ParsedResults || data.ParsedResults.length === 0) {
    throw new Error('OCR.space returned no results. The image may be too large or unreadable.');
  }

  const text = data.ParsedResults.map((r) => r.ParsedText).join('\n\n');
  const wordCount = text.split(/\s+/).filter((w) => w).length;

  onStatus(`OCR complete (${wordCount} words extracted)`);

  return text;
}

// ==================== TESSERACT FALLBACK ====================

/**
 * Extract text from image using Tesseract.js (offline fallback).
 * Tesseract must be loaded via CDN script tag.
 *
 * @param file - Image file to process
 * @param onStatus - Callback for status updates
 * @returns Promise resolving to extracted text
 */
export async function ocrWithTesseract(
  file: File,
  onStatus: OnStatusCallback
): Promise<string> {
  if (!window.Tesseract) {
    throw new Error('Tesseract.js is not loaded. Make sure the CDN script tag is included.');
  }

  onStatus('Loading offline OCR engine (first run is slow)...');

  const result = await window.Tesseract.recognize(file, 'eng', {
    logger: (message) => {
      if (message.status === 'recognizing text') {
        const progress = Math.round((message.progress || 0) * 100);
        onStatus(`Recognizing text... ${progress}%`);
      }
    },
  });

  return result.data.text;
}

// ==================== EXPORTS ====================

export default {
  compressImage,
  ocrWithOcrSpace,
  ocrWithTesseract,
};
