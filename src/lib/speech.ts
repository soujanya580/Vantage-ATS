// Shared Web Speech Synthesis helper with en-IN -> en-GB -> en* prioritization

export interface EnglishVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  label: string;
  isDefaultRecommended: boolean;
}

export interface SpeakOptions {
  voiceURI?: string;
  rate?: number;
  pitch?: number;
  containsName?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason?: string) => void;
}

export interface SpeakResult {
  started: boolean;
  blocked: boolean;
  cancel: () => void;
}

function voicePriorityScore(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();

  if (lang === 'en-in' || lang.startsWith('en_in')) {
    return name.includes('google') || name.includes('natural') ? 100 : 95;
  }
  if (lang === 'en-gb' || lang.startsWith('en_gb') || name.includes('united kingdom') || name.includes('uk')) {
    return name.includes('google') || name.includes('natural') ? 85 : 80;
  }
  if (lang.startsWith('en')) {
    return name.includes('google') || name.includes('natural') ? 65 : 55;
  }
  return 0;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function getRawEnglishVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  const all = window.speechSynthesis.getVoices();
  const english = all.filter((v) => (v.lang || '').toLowerCase().startsWith('en'));
  const source = english.length > 0 ? english : all;
  return [...source].sort((a, b) => voicePriorityScore(b) - voicePriorityScore(a));
}

export function getEnglishVoiceOptions(): EnglishVoiceOption[] {
  const voices = getRawEnglishVoices();
  const bestUri = voices[0]?.voiceURI || '';
  return voices.map((v) => {
    const langTag = v.lang || 'en';
    const cleanName = v.name.replace(/\s*\([^)]*\)\s*$/, '').trim() || v.name;
    return {
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      label: `${cleanName} (${langTag})`,
      isDefaultRecommended: v.voiceURI === bestUri,
    };
  });
}

export function pickPreferredEnglishVoice(preferredVoiceURI?: string): SpeechSynthesisVoice | null {
  const voices = getRawEnglishVoices();
  if (voices.length === 0) return null;
  if (preferredVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === preferredVoiceURI || v.name === preferredVoiceURI);
    if (exact) return exact;
  }
  return voices[0] || null;
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore speech cancel errors
  }
}

export function speakText(text: string, options: SpeakOptions = {}): SpeakResult {
  if (!isSpeechSynthesisSupported()) {
    options.onEnd?.();
    return { started: false, blocked: false, cancel: () => {} };
  }

  const trimmed = (text || '').trim();
  if (!trimmed) {
    options.onEnd?.();
    return { started: false, blocked: false, cancel: () => {} };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(trimmed);
    const chosenVoice = pickPreferredEnglishVoice(options.voiceURI);

    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang || 'en-IN';
    } else {
      utterance.lang = 'en-IN';
    }

    // Slightly slower rate when pronouncing candidate names so names sound clear and natural
    const baseRate = typeof options.rate === 'number' ? options.rate : options.containsName ? 0.95 : 1.0;
    utterance.rate = Math.min(1.3, Math.max(0.75, baseRate));
    utterance.pitch = typeof options.pitch === 'number' ? options.pitch : 1.0;

    let blocked = false;
    utterance.onstart = () => {
      options.onStart?.();
    };
    utterance.onend = () => {
      options.onEnd?.();
    };
    utterance.onerror = (evt) => {
      const reason = (evt as SpeechSynthesisErrorEvent | undefined)?.error || 'speech_error';
      if (reason === 'not-allowed' || reason === 'interrupted') {
        blocked = reason === 'not-allowed';
      }
      options.onError?.(reason);
    };

    window.speechSynthesis.speak(utterance);

    return {
      started: true,
      blocked,
      cancel: () => stopSpeaking(),
    };
  } catch (err) {
    options.onError?.(err instanceof Error ? err.message : 'speech_error');
    return { started: false, blocked: true, cancel: () => {} };
  }
}

/**
 * Subscribe to browser voice list changes (Chrome loads voices asynchronously).
 */
export function subscribeToVoicesChanged(callback: (voices: EnglishVoiceOption[]) => void): () => void {
  if (!isSpeechSynthesisSupported()) return () => {};
  const handler = () => callback(getEnglishVoiceOptions());
  window.speechSynthesis.addEventListener?.('voiceschanged', handler);
  return () => {
    window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
  };
}
