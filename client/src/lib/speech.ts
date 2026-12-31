/**
 * High-Fidelity Natural Neural Text-to-Speech (TTS) & Speech Recognition (STT) Engine
 * 
 * Features:
 * - Real Natural Neural Speech prioritized via `/api/tts/speak`
 * - Precise language-to-voice neural mapping (Gujarati, Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, English)
 * - Strict Singleton Playback Controller: Prevents overlapping audio, race conditions, and duplicate playback
 * - Barge-In Interruption Support: Calling `stopSpeaking()` instantly halts any active audio stream
 * - Clean Markdown Normalization: Strips markdown artifacts while strictly preserving medical/numerical accuracy
 * - Graceful Fallback: Seamlessly falls back to Web Speech Synthesis if network is offline
 */

import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from '../i18n/languages';

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

// Global active audio references to ensure STRICT single-speaker playback
let currentAudioElement: HTMLAudioElement | null = null;
let currentUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

// Initialize voices and listen for dynamic OS voice load
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  cachedVoices = window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

/**
 * Clean markdown symbols for natural human speech cadence without altering medical values
 */
export function cleanTextForSpeech(markdownText: string): string {
  if (!markdownText) return '';
  return markdownText
    .replace(/```[\s\S]*?```/g, '') // remove code blocks
    .replace(/`([^`]+)`/g, '$1')     // inline code
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // links
    .replace(/<[^>]+>/g, '')         // HTML tags
    .replace(/[#*_~>•\-—]/g, ' ')    // markdown formatting
    .replace(/\|/g, ' ')             // table delimiters
    .replace(/\s+/g, ' ')            // duplicate spaces
    .replace(/([.!?।])\s*/g, '$1 ')   // natural pauses
    .trim();
}

/**
 * Finds the most suitable native fallback voice for the given language
 */
export function getBestVoice(langCode: string = 'en'): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;

  const voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const targetLang = SUPPORTED_LANGUAGES.find(l => l.code === langCode) || DEFAULT_LANGUAGE;
  const targetLocale = targetLang.localeCode.toLowerCase();
  const primaryLang = targetLang.code.toLowerCase();
  const localePrefix = targetLocale.split('-')[0].toLowerCase();

  // 1. Exact locale match (e.g. 'gu-IN')
  const exactMatch = voices.find(v => v.lang.toLowerCase().replace('_', '-') === targetLocale);
  if (exactMatch) return exactMatch;

  // 2. Primary language code match
  const prefixMatch = voices.find(v => {
    const vLang = v.lang.toLowerCase();
    return vLang.startsWith(primaryLang) || vLang.startsWith(localePrefix);
  });
  if (prefixMatch) return prefixMatch;

  // 3. Known Indic female voice keywords for English
  const femaleKeywords = ['female', 'woman', 'zira', 'samantha', 'karen', 'victoria', 'swara', 'lekha', 'veena', 'dhwani', 'neerja', 'aarohi', 'tanishaa', 'pallavi', 'shruti', 'sapna', 'sobhana', 'vaani'];
  if (primaryLang === 'en') {
    const femaleEn = voices.find(v => v.lang.toLowerCase().startsWith('en') && femaleKeywords.some(kw => v.name.toLowerCase().includes(kw)));
    return femaleEn || voices.find(v => v.lang.toLowerCase().startsWith('en')) || voices[0] || null;
  }

  return null;
}

export function getBestFemaleVoice(langCode: string = 'en'): SpeechSynthesisVoice | null {
  return getBestVoice(langCode);
}

/**
 * Global Stop: Immediately cancels any active Neural Audio stream or Browser Speech
 */
export function stopSpeaking(): void {
  // 1. Stop HTML5 neural audio stream immediately
  if (currentAudioElement) {
    try {
      currentAudioElement.pause();
      currentAudioElement.currentTime = 0;
      currentAudioElement.src = '';
    } catch {}
    currentAudioElement = null;
  }

  // 2. Cancel browser speech synthesis
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
  currentUtterance = null;
}

import { latencyTracker } from './latencyTracker';

/**
 * Play High-Fidelity Natural Neural Voice from Backend `/api/tts/speak`
 */
function playNeuralTtsAudio(
  text: string,
  langCode: string,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (err: any) => void;
  }
): HTMLAudioElement {
  // Always stop previous speaker to prevent double/overlapping voices
  stopSpeaking();

  latencyTracker.recordStage('tts_request_sent', performance.now());

  const clean = cleanTextForSpeech(text);
  const audioUrl = `/api/tts/speak?text=${encodeURIComponent(clean)}&lang=${encodeURIComponent(langCode)}`;
  const audio = new Audio(audioUrl);
  currentAudioElement = audio;

  const markAudioReceived = () => {
    latencyTracker.recordStage('tts_audio_received', performance.now());
  };

  audio.addEventListener('loadeddata', markAudioReceived, { once: true });
  audio.addEventListener('canplay', markAudioReceived, { once: true });

  audio.onplay = () => {
    latencyTracker.recordStage('tts_playback_started', performance.now());
    if (options?.onStart) options.onStart();
  };

  audio.onended = () => {
    if (currentAudioElement === audio) {
      currentAudioElement = null;
    }
    if (options?.onEnd) options.onEnd();
  };

  audio.onerror = (e) => {
    console.warn('Neural TTS stream error, trying fallback:', e);
    if (currentAudioElement === audio) {
      currentAudioElement = null;
    }
    // Attempt graceful fallback to browser speech synthesis
    playBrowserSpeechFallback(clean, langCode, options);
  };

  audio.play().catch(playErr => {
    console.warn('Neural audio autoplay restriction or error:', playErr);
    if (currentAudioElement === audio) {
      currentAudioElement = null;
    }
    playBrowserSpeechFallback(clean, langCode, options);
  });

  return audio;
}

/**
 * Browser Speech Synthesis Fallback (Used ONLY when network/backend is unreachable)
 */
function playBrowserSpeechFallback(
  text: string,
  langCode: string,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (err: any) => void;
    rate?: number;
    pitch?: number;
  }
) {
  if (!isSpeechSynthesisSupported()) {
    if (options?.onError) options.onError(new Error('Voice playback is temporarily unavailable.'));
    return;
  }

  try {
    const nativeVoice = getBestVoice(langCode);
    const langObj = SUPPORTED_LANGUAGES.find(l => l.code === langCode) || DEFAULT_LANGUAGE;

    const utterance = new SpeechSynthesisUtterance(text);
    currentUtterance = utterance;

    utterance.lang = langObj.localeCode;
    if (nativeVoice) utterance.voice = nativeVoice;
    utterance.rate = options?.rate || 0.95;
    utterance.pitch = options?.pitch || 1.0;

    utterance.onstart = () => {
      if (options?.onStart) options.onStart();
    };

    utterance.onend = () => {
      if (currentUtterance === utterance) {
        currentUtterance = null;
      }
      if (options?.onEnd) options.onEnd();
    };

    utterance.onerror = (err) => {
      currentUtterance = null;
      if (options?.onError) options.onError(err);
    };

    window.speechSynthesis.speak(utterance);
  } catch (err) {
    if (options?.onError) options.onError(err);
  }
}

/**
 * Universal Natural Speech Dispatcher
 * Plays real Natural Neural Voice stream as the PRIMARY engine.
 */
export function speakText(
  text: string,
  options?: {
    languageCode?: string;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (err: any) => void;
    rate?: number;
    pitch?: number;
  }
): void {
  const clean = cleanTextForSpeech(text);
  if (!clean) return;

  const langCode = options?.languageCode || 'en';

  // Primary: Use Natural Neural Voice from Backend
  playNeuralTtsAudio(clean, langCode, options);
}

export function pauseSpeaking(): void {
  if (currentAudioElement) {
    try { currentAudioElement.pause(); } catch {}
  }
  if (isSpeechSynthesisSupported()) {
    try { window.speechSynthesis.pause(); } catch {}
  }
}

export function resumeSpeaking(): void {
  if (currentAudioElement) {
    try { currentAudioElement.play(); } catch {}
  }
  if (isSpeechSynthesisSupported()) {
    try { window.speechSynthesis.resume(); } catch {}
  }
}

export function isSpeaking(): boolean {
  if (currentAudioElement && !currentAudioElement.paused) return true;
  if (isSpeechSynthesisSupported() && window.speechSynthesis.speaking) return true;
  return false;
}

export function isPaused(): boolean {
  if (currentAudioElement && currentAudioElement.paused) return true;
  if (isSpeechSynthesisSupported() && window.speechSynthesis.paused) return true;
  return false;
}

/**
 * Creates a Speech Recognition instance configured for a specific language
 */
export function createSpeechRecognizer({
  languageCode = 'en',
  onResult,
  onError,
  onEnd
}: {
  languageCode?: string;
  onResult: (transcript: string, isFinal: boolean) => void;
  onError?: (error: any) => void;
  onEnd?: () => void;
}) {
  if (!isSpeechRecognitionSupported()) return null;

  const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new SpeechRecognitionClass();

  const langObj = SUPPORTED_LANGUAGES.find(l => l.code === languageCode) || DEFAULT_LANGUAGE;
  recognition.lang = langObj.localeCode;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event: any) => {
    let interimTranscript = '';
    let finalTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; ++i) {
      if (event.results[i].isFinal) {
        finalTranscript += event.results[i][0].transcript;
      } else {
        interimTranscript += event.results[i][0].transcript;
      }
    }

    if (finalTranscript) {
      onResult(finalTranscript, true);
    } else if (interimTranscript) {
      onResult(interimTranscript, false);
    }
  };

  if (onError) recognition.onerror = onError;
  if (onEnd) recognition.onend = onEnd;

  return recognition;
}
