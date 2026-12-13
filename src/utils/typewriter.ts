/**
 * Natural Vietnamese punctuation-aware typewriter utilities.
 * Uses Unicode codepoint slicing (`Array.from`) so Vietnamese diacritics and symbols never corrupt mid-character.
 */

export function getCharDelayMs(ch: string): number {
  if (ch === '.' || ch === '!' || ch === '?' || ch === '…') return 135;
  if (ch === ',' || ch === ';' || ch === ':' || ch === '—') return 80;
  if (ch === ' ') return 18;
  return 26;
}

export function splitLetterBodyLines(body: string): string[] {
  const normalized = body.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  return normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export interface TypewriterSliceState {
  lines: string[];
  activeLineIndex: number | null;
  signature: string;
  isTypingSignature: boolean;
  isComplete: boolean;
  totalChars: number;
}

export function sliceTypewriterState(
  bodyLines: readonly string[],
  signature: string,
  visibleChars: number,
): TypewriterSliceState {
  const lineArrays = bodyLines.map((line) => Array.from(line));
  const sigChars = Array.from(signature);
  const totalChars = lineArrays.reduce((acc, chars) => acc + chars.length, 0) + sigChars.length;

  const clamped = Math.max(0, Math.min(visibleChars, totalChars));
  let remaining = clamped;
  let activeLineIndex: number | null = null;
  const lines: string[] = [];

  for (let i = 0; i < lineArrays.length; i++) {
    const chars = lineArrays[i];
    if (remaining >= chars.length) {
      lines.push(bodyLines[i]);
      remaining -= chars.length;
    } else if (remaining > 0) {
      lines.push(chars.slice(0, remaining).join(''));
      activeLineIndex = i;
      remaining = 0;
    } else {
      lines.push('');
      if (activeLineIndex === null && clamped === 0 && i === 0) {
        activeLineIndex = 0;
      }
    }
  }

  let visibleSignature = '';
  let isTypingSignature = false;
  if (clamped >= totalChars) {
    visibleSignature = signature;
  } else if (remaining > 0) {
    visibleSignature = sigChars.slice(0, remaining).join('');
    isTypingSignature = true;
  }

  return {
    lines,
    activeLineIndex: clamped >= totalChars ? null : activeLineIndex,
    signature: visibleSignature,
    isTypingSignature,
    isComplete: clamped >= totalChars,
    totalChars,
  };
}
