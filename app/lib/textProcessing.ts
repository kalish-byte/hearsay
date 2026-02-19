/**
 * Text Processing Library for Law Textbook TTS
 * Handles citation detection, footnote splitting, and text segmentation
 */

// ==================== TYPES ====================

export interface Segment {
  id: string;
  text: string;
  type: 'body' | 'citation' | 'footnote' | 'heading';
}

interface CitationRange {
  start: number;
  end: number;
  text: string;
}

interface Paragraph {
  text: string;
  type: 'body' | 'footnote';
}

// ==================== CITATION PATTERNS ====================

/**
 * Citation tail patterns — match the numeric citation part that follows a title.
 * Example: "HENRY M. HART, JR.—THE AIMS OF THE CRIMINAL LAW 23 Law and Contemporary Problems 401(1958), 402-406"
 *   → body: "HENRY M. HART, JR.—THE AIMS OF THE CRIMINAL LAW"
 *   → citation: "23 Law and Contemporary Problems 401(1958), 402-406"
 */
const CITE_TAIL_PATTERNS = [
  // "23 Law and Contemporary Problems 401(1958), 402-406" — volume + journal + page(year), page-range
  /\d+\s+[A-Z][a-zA-Z.&\s]+?\s+\d+\s*\(\d{4}\)[,\s]*\d*[-–\d,\s]*/g,

  // "520 U.S. 681 (1997)" / "123 S. Ct. 456" / "45 F.3d 789" — volume + reporter + page + optional year
  /\d+\s+(?:U\.S\.|S\.\s*Ct\.|L\.\s*Ed\.(?:\s*2d)?|F\.\s*(?:2d|3d|4th)|F\.\s*Supp\.\s*(?:2d|3d)?|So\.\s*(?:2d|3d)?|N\.(?:E|W|Y)\.\s*(?:2d|3d)?|A\.\s*(?:2d|3d)?|P\.\s*(?:2d|3d)?|Cal\.\s*(?:2d|3d|4th|5th)?|S\.(?:E|W)\.\s*(?:2d)?)\s*\d+(?:[-–,\s]+\d+)*(?:\s*\(\w+\.?\s*\d{4}\))?/g,

  // Statutory: "18 U.S.C. § 1001" / "42 U.S.C.A. § 1983"
  /\d+\s+U\.S\.C\.(?:\.A\.)?\s*§+\s*\d+[\w().\s]*/g,

  // Regulatory: "29 C.F.R. § 1910.134(d)(1)"
  /\d+\s+C\.F\.R\.\s*§+\s*\d+[\w().]*(?:\([a-z]\))?/g,

  // "Id." / "Id. at 405"
  /\bId\.\s*(?:at\s+\d+(?:[-–]\d+)?)?/g,

  // "Smith, supra note 12, at 45"
  /\b\w+,?\s*supra\s+(?:note\s+)?\d+(?:,?\s*at\s+\d+)?/gi,

  // "Jones, infra note 3"
  /\b\w+,?\s*infra\s+(?:note\s+)?\d+(?:,?\s*at\s+\d+)?/gi,

  // Page ranges that follow citations: ", at 402-406" / ", 123-45"
  /,\s*(?:at\s+)?\d+[-–]\d+/g,

  // Parenthetical year at end: "(1958)" / "(2d Cir. 2003)"
  /\(\d*\w*\.?\s*(?:Cir\.\s*)?\d{4}\)/g,
];

/**
 * Full-match patterns for things that are entirely citation (no title to preserve).
 * Example: "See Smith v. Jones, 520 U.S. 681 (1997)"
 */
const FULL_CITE_PATTERNS = [
  // Signal phrases: "See Smith v. Jones, 520 U.S. 681 (1997)"
  /\b(?:See|See,?\s*e\.g\.,?|Cf\.|But see|See also|Accord|Compare|But cf\.)\s+[A-Z][a-zA-Z']+\s+v\.?\s+[A-Z][a-zA-Z']+[^.]*?\(\d{4}\)/g,
];

// ==================== HELPERS ====================

/**
 * Find all citation ranges in a text string.
 * Returns non-overlapping, merged ranges.
 */
function findCitationRanges(text: string): CitationRange[] {
  const ranges: CitationRange[] = [];

  // Helper to add a range if it doesn't overlap existing ones
  function addRange(start: number, end: number): void {
    const matched = text.slice(start, end).trim();
    if (matched.length <= 3) return;

    const overlaps = ranges.some(
      (r) =>
        (start >= r.start && start < r.end) ||
        (end > r.start && end <= r.end) ||
        (start <= r.start && end >= r.end)
    );

    if (!overlaps) {
      ranges.push({ start, end, text: matched });
    }
  }

  // First: full-cite patterns (entire match is citation)
  for (const pattern of FULL_CITE_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      addRange(match.index, match.index + match[0].length);
    }
  }

  // Then: citation tails (just the reference part after a title)
  for (const pattern of CITE_TAIL_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      addRange(match.index, match.index + match[0].length);
    }
  }

  ranges.sort((a, b) => a.start - b.start);

  // Merge overlapping/adjacent ranges
  const merged: CitationRange[] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end + 2) {
      last.end = Math.max(last.end, r.end);
      last.text = text.slice(last.start, last.end).trim();
    } else {
      merged.push({ ...r });
    }
  }

  return merged;
}

/**
 * Count how many citation-like signals are in a piece of text.
 * Used to distinguish body text from footnotes.
 */
function countCiteSignals(text: string): number {
  let count = 0;

  // Volume + reporter patterns (e.g., "33 B.U.L.Rev." or "520 U.S. 681")
  count += (text.match(
    /\d+\s+[A-Z][a-zA-Z.]+(?:\s*(?:Rev|L\.J|L\.\s*Rev|Law|J\.|Rep))/g
  ) || []).length;

  // Standard reporters
  count += (
    text.match(/\d+\s+(?:U\.S\.|S\.\s*Ct\.|F\.\s*(?:2d|3d)|L\.\s*Ed)/g) || []
  ).length;

  // Year in parens
  count += (text.match(/\(\d{4}\)/g) || []).length;

  // "v." case pattern
  count += (text.match(/\bv\.\s+/g) || []).length;

  // "supra" / "infra"
  count += (text.match(/\b(?:supra|infra)\b/gi) || []).length;

  // "Id." / "Id. at"
  count += (text.match(/\bId\.\s*/g) || []).length;

  // Section symbols
  count += (text.match(/§/g) || []).length;

  // Journal/review abbreviations
  count += (
    text.match(
      /\b(?:L\.Rev\.|L\.J\.|Am\.J\.|Yale\s+L|Harv\.\s*L|Stan\.\s*L|Colum\.\s*L|Mich\.\s*L|B\.U\.L)/g
    ) || []
  ).length;

  return count;
}

/**
 * Split long text into groups of ~2-3 sentences for better TTS pacing.
 */
function splitIntoSentenceGroups(text: string, maxLen: number = 400): string[] {
  // Split on sentence boundaries (period/question/exclamation followed by space and capital)
  const sentenceBreaks = text.split(
    /(?<=[.!?]["'\u201d\u2019)]*)\s+(?=[A-Z"\u201c\u2018(])/
  );
  const groups: string[] = [];
  let current = '';

  for (const sentence of sentenceBreaks) {
    if (current.length + sentence.length > maxLen && current) {
      groups.push(current.trim());
      current = sentence;
    } else {
      current += (current ? ' ' : '') + sentence;
    }
  }

  if (current.trim()) {
    groups.push(current.trim());
  }

  return groups;
}

/**
 * Helper: classify a chunk as body text or split out citations.
 */
function addBodyOrCitation(
  text: string,
  result: Segment[],
  startId: number
): void {
  let id = startId;
  const citations = findCitationRanges(text);

  if (!citations.length) {
    result.push({ id: `seg-${id++}`, text: text, type: 'body' });
  } else {
    let lastEnd = 0;
    for (const c of citations) {
      const before = text.slice(lastEnd, c.start).trim();
      if (before) {
        result.push({ id: `seg-${id++}`, text: before, type: 'body' });
      }
      result.push({ id: `seg-${id++}`, text: c.text, type: 'citation' });
      lastEnd = c.end;
    }
    const after = text.slice(lastEnd).trim();
    if (after) {
      result.push({ id: `seg-${id++}`, text: after, type: 'body' });
    }
  }
}

// ==================== MAIN PROCESSING ====================

/**
 * Process raw text into segments.
 * Handles:
 * - Header stripping (page numbers, running headers)
 * - Footnote detection and splitting
 * - Paragraph joining
 * - Citation detection within body text
 * - Heading classification
 */
export function processTextIntoSegments(rawText: string): Segment[] {
  let lines = rawText.split('\n');

  // --- Step 0: Strip page headers ---
  // Textbook pages typically start with a page number and/or a running header
  // (e.g., "2" then "INTRODUCTION: SETTING THE STAGE").
  // Strip leading lines that are: just a number, all-caps short titles,
  // or short non-sentence lines (< 80 chars, no period at end).
  let headerLines = 0;
  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const line = lines[i].trim();
    if (!line) {
      headerLines = i + 1;
      continue;
    }

    // Standalone page number (just digits, maybe with a period)
    if (/^\d{1,4}\.?$/.test(line)) {
      headerLines = i + 1;
      continue;
    }

    // Short all-caps line = running header (e.g., "INTRODUCTION: SETTING THE STAGE")
    if (
      line.length < 80 &&
      line === line.toUpperCase() &&
      /[A-Z]/.test(line)
    ) {
      headerLines = i + 1;
      continue;
    }

    // Short mixed-case header like "Chapter 1" or "The Aims of Criminal Law"
    // Only if it's short and doesn't end with sentence punctuation
    if (line.length < 60 && !/[.!?]$/.test(line) && !/^[a-z]/.test(line)) {
      // Check if the NEXT non-empty line looks like body text (starts a real sentence)
      const nextContent = lines.slice(i + 1).find((l) => l.trim());
      if (
        nextContent &&
        /^[A-Z]/.test(nextContent.trim()) &&
        nextContent.trim().length > 60
      ) {
        headerLines = i + 1;
        continue;
      }
    }

    break; // Hit real content, stop stripping
  }

  if (headerLines > 0) {
    lines = lines.slice(headerLines);
  }

  // --- Step 1: Find the footnote split point ---
  // Strategy: scan from the bottom up. Footnotes are at the bottom and are
  // citation-dense. Walk upward from the last line, accumulating text,
  // until we hit a stretch that looks like normal body prose.

  let footnoteSplitLine = lines.length; // default: no footnotes found

  // Check for explicit separator line (dashes, underscores, etc.)
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (/^[-_=~─━—–]{3,}$/.test(t)) {
      footnoteSplitLine = i;
      break;
    }
    if (
      t.length <= 20 &&
      t.length >= 2 &&
      /^[^a-zA-Z0-9]*$/.test(t) &&
      t !== ''
    ) {
      footnoteSplitLine = i;
      break;
    }
  }

  // If no separator found, scan from the bottom up line-by-line.
  // Two-pass approach:
  //   Pass A: Look for lines starting with a footnote number (e.g., "1." or "2 ")
  //   Pass B: Look for a cluster of consecutive citation-dense lines at the bottom
  // Either pass can establish the footnote boundary.
  if (footnoteSplitLine === lines.length) {
    // --- Pass A: Footnote-number anchored detection ---
    let candidateA = -1;
    for (let i = lines.length - 1; i >= Math.floor(lines.length * 0.6); i--) {
      const line = lines[i].trim();
      if (!line) continue;
      const startsWithFootnoteNum = /^\d{1,3}[.\s]/.test(line);
      const signals = countCiteSignals(line);
      if (startsWithFootnoteNum && signals >= 2) {
        candidateA = i;
        // Keep scanning up to find earlier footnote lines
        continue;
      } else if (candidateA > 0) {
        break;
      }
    }

    // --- Pass B: Bottom-up consecutive citation-dense line scan ---
    // Scan from the bottom. Track consecutive non-empty lines that have citation signals.
    // When we hit a line with 0 signals and >20 chars, that's the body/footnote boundary.
    // Require at least 2 consecutive citation-bearing lines to trigger.
    let candidateB = -1;
    let consecutiveCiteLines = 0;
    for (let i = lines.length - 1; i >= Math.floor(lines.length * 0.5); i--) {
      const line = lines[i].trim();
      if (!line) continue;

      const signals = countCiteSignals(line);

      if (signals > 0) {
        consecutiveCiteLines++;
        continue;
      }

      // Line has zero citation signals
      if (consecutiveCiteLines >= 2 && line.length > 20) {
        // This line is body text. Footnotes start below.
        for (let j = i + 1; j < lines.length; j++) {
          if (lines[j].trim()) {
            candidateB = j;
            break;
          }
        }
        break;
      }

      // Reset if we hit a non-cite line before accumulating enough
      consecutiveCiteLines = 0;
    }

    // Pick the earlier (higher up) candidate — catches more footnote content
    const candidates = [candidateA, candidateB].filter(c => c > 0);
    if (candidates.length > 0) {
      footnoteSplitLine = Math.min(...candidates);
    }

    // Safety: footnotes should be at most ~30% of total lines
    const footnoteRatio = (lines.length - footnoteSplitLine) / lines.length;
    if (footnoteRatio > 0.35) footnoteSplitLine = lines.length;
    // Safety: don't mark everything as footnotes
    if (footnoteSplitLine <= 2) footnoteSplitLine = lines.length;
  }

  // --- Step 2: Build body lines and footnote lines ---
  const bodyLines = lines.slice(0, footnoteSplitLine);
  const footnoteLines = lines.slice(footnoteSplitLine);

  // --- Step 3: Join lines into paragraphs (body) ---
  const paragraphs: Paragraph[] = [];

  function joinIntoParagraphs(lineArr: string[], type: 'body' | 'footnote'): void {
    let currentPara = '';
    for (let i = 0; i < lineArr.length; i++) {
      const line = lineArr[i].trim();
      const nextLine = (lineArr[i + 1] || '').trim();

      // Skip separator lines
      if (/^[-_=~─━—–]{3,}$/.test(line)) continue;

      // Empty line = paragraph break
      if (!line) {
        if (currentPara.trim()) {
          paragraphs.push({ text: currentPara.trim(), type });
          currentPara = '';
        }
        continue;
      }

      // Starts lowercase or with page numbers/parens = continuation
      if (currentPara && (/^[a-z]/.test(line) || /^\(\d{4}\)/.test(line))) {
        currentPara += ' ' + line;
        continue;
      }

      // In footnotes: line starting with digits followed by comma/space
      // (like "76, 193") = continuation of previous
      if (
        type === 'footnote' &&
        currentPara &&
        /^\d{1,4}[,\s]/.test(line) &&
        !/^\d{1,3}\.\s+[A-Z]/.test(line)
      ) {
        currentPara += ' ' + line;
        continue;
      }

      // Check if this line is a heading
      const isHeadingLine =
        (line.length < 80 && line === line.toUpperCase() && /[A-Z]/.test(line)) ||
        /^(?:CHAPTER|SECTION|PART|Article|Chapter|Section|ARTICLE|NOTE|NOTES)\s+/i.test(line) ||
        /^(?:[IVX]+\.|[A-Z]\.|§\s*\d)/.test(line);

      const endsWithSentence = /[.!?;:)"'\u201d\u2019]*\s*$/.test(line);
      const isShortLine = line.length < 60;
      const nextStartsNew =
        /^[A-Z"\u201c\u2018(]/.test(nextLine) && nextLine.length > 0;

      if (!currentPara) {
        currentPara = line;
      } else if (isHeadingLine) {
        if (currentPara.trim()) paragraphs.push({ text: currentPara.trim(), type });
        currentPara = line;
      } else if (endsWithSentence && isShortLine && nextStartsNew) {
        currentPara += ' ' + line;
        paragraphs.push({ text: currentPara.trim(), type });
        currentPara = '';
      } else {
        currentPara += ' ' + line;
      }
    }
    if (currentPara.trim()) {
      paragraphs.push({ text: currentPara.trim(), type });
    }
  }

  joinIntoParagraphs(bodyLines, 'body');
  joinIntoParagraphs(footnoteLines, 'footnote');

  // --- Step 4: Classify and split paragraphs into segments ---
  const result: Segment[] = [];
  let id = 0;

  for (const para of paragraphs) {
    const trimmed = para.text;
    if (!trimmed) continue;

    // Footnotes stay as footnotes
    if (para.type === 'footnote') {
      result.push({ id: `seg-${id++}`, text: trimmed, type: 'footnote' });
      continue;
    }

    // Heading detection
    if (
      trimmed.length < 80 &&
      !trimmed.endsWith('.') &&
      (trimmed === trimmed.toUpperCase() ||
        /^(?:(?:CHAPTER|SECTION|PART|Article|Chapter|Section)\s+\w+|[A-Z][A-Z\s]{2,}|§\s*\d)/.test(
          trimmed
        ) ||
        /^[IVX]+\.\s+/.test(trimmed))
    ) {
      result.push({ id: `seg-${id++}`, text: trimmed, type: 'heading' });
      continue;
    }

    // For long body paragraphs, split into sentence groups
    if (trimmed.length > 500) {
      const sentences = splitIntoSentenceGroups(trimmed);
      for (const chunk of sentences) {
        addBodyOrCitation(chunk, result, id);
        id = result.length;
      }
      continue;
    }

    // Body text with inline citation detection
    addBodyOrCitation(trimmed, result, id);
    id = result.length;
  }

  return result;
}
