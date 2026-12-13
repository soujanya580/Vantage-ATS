// Helpers for generating natural, speakable candidate first names,
// phonetic speech overrides, and enforcing concise one-sentence AI questions.

const EMOJI_AND_SYMBOL_RE = /[\p{Extended_Pictographic}\p{Symbol}]/gu;

function toTitleCaseWord(word: string): string {
  const clean = word.trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

/**
 * Clean a raw name or preferred name into a natural first name safe for TTS & greetings:
 * - Uses preferredName first when provided and non-empty
 * - Strips dots, underscores, digits, emojis, brackets
 * - Drops single-letter initial tokens (e.g. "S", "S.", "K.")
 * - Returns the first remaining multi-letter word in Title Case
 * - Falls back to "there" when nothing speakable remains
 */
export function speakableName(fullName?: string | null, preferredName?: string | null): string {
  const candidates = [preferredName, fullName];

  for (const rawInput of candidates) {
    if (!rawInput || typeof rawInput !== 'string') continue;

    // Strip brackets and their contents if someone wrote "Priya (she/her)", or keep words cleanly
    const stripped = rawInput
      .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
      .replace(EMOJI_AND_SYMBOL_RE, ' ')
      .replace(/[._\d/\\|@#~$%^&*+=<>`"'!?,:;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!stripped) continue;

    const tokens = stripped
      .split(' ')
      .map((token) => token.replace(/^-+|-+$/g, '').trim())
      .filter(Boolean);

    // Filter out single-letter tokens (initials like "S", "K", "A")
    const meaningful = tokens.filter((token) => {
      const lettersOnly = token.replace(/[^a-zA-Z\p{L}]/gu, '');
      return lettersOnly.length >= 2;
    });

    if (meaningful.length > 0) {
      return toTitleCaseWord(meaningful[0]);
    }
  }

  return 'there';
}

/**
 * Resolve what TTS should actually speak aloud:
 * - Uses phonetic `namePronunciation` ONLY for audio synthesis if non-empty
 * - Otherwise uses clean `speakableName(fullName, preferredName)`
 */
export function resolveSpeechName(
  fullName?: string | null,
  preferredName?: string | null,
  namePronunciation?: string | null,
): string {
  const phonetic = typeof namePronunciation === 'string' ? namePronunciation.trim() : '';
  if (phonetic) {
    return phonetic;
  }
  return speakableName(fullName, preferredName);
}

/**
 * Replace raw full names, surnames, initialed variants, or ALL-CAPS occurrences in AI text
 * with the clean `speakName` so captions and transcripts stay natural.
 */
export function sanitizeAiTextWithSpeakName(
  text: string,
  fullName?: string | null,
  speakName?: string | null,
): string {
  if (!text) return '';
  const target = (speakName && speakName.trim()) || speakableName(fullName);
  let output = text;

  const rawFull = (fullName || '').trim();
  if (rawFull && target && target !== 'there') {
    const escapedFull = rawFull.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(`\\b${escapedFull}\\b`, 'gi'), target);

    // Also replace ALL-CAPS version of speakName if Gemini echoed it
    const upperTarget = target.toUpperCase();
    if (upperTarget !== target) {
      const escapedTarget = upperTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      output = output.replace(new RegExp(`\\b${escapedTarget}\\b`, 'g'), target);
    }

    // Replace "Priya S." or "Priya S" where trailing single initial follows target
    const escapedSpeak = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(`\\b${escapedSpeak}\\s+[A-Za-z]\\.?\\b`, 'gi'), target);
  }

  return output.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Enforce the one-sentence-question rule for AI interviewer prompts:
 * - Collapses newlines/whitespace
 * - If a short greeting ("Hi Priya, ") precedes a single question, preserves them as max 1-2 short clauses ending in '?'
 * - Strips extra follow-up sentences after the first question mark
 */
export function enforceOneSentenceQuestion(raw: string): string {
  const normalized = (raw || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';

  const sentences = normalized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const firstQuestionSentence = sentences.find((s) => s.endsWith('?'));
  if (firstQuestionSentence) {
    return firstQuestionSentence;
  }

  const qMarkIdx = normalized.indexOf('?');
  if (qMarkIdx !== -1) {
    return normalized.slice(0, qMarkIdx + 1).trim();
  }

  // No '?' yet: keep only the first sentence and end with '?'
  const first = (sentences[0] || normalized).replace(/[.!]+$/, '').trim();
  return first ? `${first}?` : '';
}
