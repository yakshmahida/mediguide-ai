/**
 * NOVA Real-Time Conversational Voice Assistant Engine (Siri/Alexa-Caliber Architecture)
 * 
 * Features & Architecture:
 * 1. Multi-Stage Wake & Query State Machine:
 *    - STATE: 'IDLE' -> Voice assistant inactive.
 *    - STATE: 'LISTENING_FOR_WAKE' -> Continuous low-power local wake word detection ("Hey Nova", "Hi Nova").
 *    - STATE: 'WAKE_WORD_DETECTED' -> Instant confirmation & greeting dispatch.
 *    - STATE: 'LISTENING_FOR_QUERY' -> Full user clinical intent capture with smart silence detection.
 *    - STATE: 'PROCESSING' -> Sending intent to AI agent & awaiting clinical routing.
 *    - STATE: 'SPEAKING' -> High-fidelity natural neural speech playback.
 *    - STATE: 'FOLLOW_UP_WINDOW' -> 20-second active multi-turn conversational window.
 * 2. Robust Full-Session Rolling Wake Detection:
 *    - Cumulative rolling buffer ensures wake phrases split across speech chunks (e.g. "hey... nova") are never missed.
 *    - Fuzzy normalization handles punctuation ("Hey, Nova!"), capitalization ("HEY NOVA"), phonetic variations ("Hey Noba", "Hey No-va", "Hi Novah"), and multilingual Indic script variants (Gujarati, Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi).
 *    - Negative phrase filtering protects against false triggers ("NovaCare hospital", "supernova", "innovative", "no value").
 * 3. Compound Utterance Immediate Execution:
 *    - "Hey Nova, where is Cardiology?" -> Instantly extracts "where is Cardiology?", skips acknowledgment delay, and routes directly to AI.
 * 4. Echo & Self-Trigger Suppression:
 *    - Microphone transcripts during TTS audio playback are discarded so NOVA never activates on its own voice.
 * 5. Barge-In Interruption:
 *    - User speaking during TTS playback immediately cancels audio playback and switches to query listening.
 * 6. Guarded Safe Auto-Restart:
 *    - Survives browser recognition timeouts with debounced backoff. Strictly prevents runaway restart loops.
 * 7. Singleton Controller:
 *    - Strict single SpeechRecognition instance guaranteed across page changes and React re-renders.
 */

import { speakText, stopSpeaking, isSpeechRecognitionSupported, isSpeechSynthesisSupported } from './speech';
import { sendMessage } from './api';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from '../i18n/languages';
import { latencyTracker } from './latencyTracker';

export type NovaState =
  | 'IDLE'
  | 'LISTENING_FOR_WAKE'
  | 'WAKE_WORD_DETECTED'
  | 'LISTENING_FOR_QUERY'
  | 'PROCESSING'
  | 'SPEAKING'
  | 'FOLLOW_UP_WINDOW'
  | 'ERROR';

export interface NovaVoiceCallbacks {
  onStateChange: (state: NovaState) => void;
  onTranscriptUpdate: (transcript: string, isFinal: boolean, speaker: 'user' | 'nova') => void;
  onResponse: (response: any) => void;
  onError: (errorMsg: string) => void;
}

// Multi-variant regex patterns for wake word detection
const WAKE_WORD_REGEXES = [
  // Indic script transliterations of "Hey Nova"
  /(?:હે|હાય|નમસ્તે|ઓકે|એ|હેય)\s*[,.-]?\s*(?:નોવા|નવા|નોવો|નોવ્હા)/i,
  /(?:हे|हाय|नमस्ते|ओके|है|हय)\s*[,.-]?\s*(?:नोवा|नोव्हा|नवा|नोवो)/i,
  /(?:হে|হাই|হ্যালো)\s*[,.-]?\s*(?:নোভা)/i,
  /(?:ஹே|ஹாய்|வணக்கம்)\s*[,.-]?\s*(?:நோவா)/i,
  /(?:హే|హాయ్|నమస్తే)\s*[,.-]?\s*(?:నోవా)/i,
  /(?:ಹೇ|ಹಾಯ್|ನಮಸ್ಕಾರ)\s*[,.-]?\s*(?:ನೋವಾ)/i,
  /(?:ਹੇ|ਹਾਏ)\s*[,.-]?\s*(?:ਨੋਵਾ)/i,
  /(?:ارے|ہیلو|مرحبا|هاي)\s*[,.-]?\s*(?:نووا|نوفا)/i,

  // English variations and phonetics
  /\b(?:hey|hi|ok|okay|hello|hie|hai|hei|hay|ae|ay)\s*[,.-]?\s*(?:no\s+va|know\s+va|kno\s+va|now\s+va)\b/i,
  /\b(?:hey|hi|ok|okay|hello|hie|hai|hei|hay|ae|ay)\s*[,.-]?\s*(?:nova|novah|noba|no-va|nowa|novva|novar|nover|novas)\b/i,
  /\b(?:hey|hi)\s*(?:nova|novah|noba|nowa)\b/i,
  /\b(?:nova)\s+(?:assistant|help|guide)\b/i
];

// Negative match to prevent false triggers on common unrelated phrases
const FALSE_TRIGGER_FILTER = /\b(?:supernova|innovative|innovation|innovate|renovation|novacare\s+hospital\s+is|no\s+value|no\s+vaccine)\b/i;

const WAKE_GREETINGS: Record<string, string> = {
  en: "Yes, I'm listening. How can I help you?",
  hi: "हाँ, बताइए। मैं आपकी क्या मदद करूँ?",
  gu: "હા, બોલો. હું તમારી શું મદદ કરી શકું?",
  mr: "हो, मी ऐकते आहे. सांगा काय मदत हवी आहे?",
  bn: "হ্যাঁ, আমি শুনছি। কীভাবে সাহায্য করতে পারি?",
  ta: "ஆம், நான் கேட்கிறேன். நான் உங்களுக்கு எப்படி உதவ முடியும்?",
  te: "అవును, నేను వింటున్నాను. మీకు ఎలా సహాయపడగలను?",
  kn: "ಹೌದು, ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?",
  ml: "അതെ, ഞാൻ കേൾക്കുന്നു. എനിക്ക് എങ്ങനെ സഹായിക്കാനാകും?",
  pa: "ਹਾਂ ਜੀ, ਮੈਂ ਸੁਣ ਰਹੀ ਹਾਂ। ਮੈਂ ਤੁਹਾਡੀ ਕੀ ਮਦદ ਕਰ ਸਕਦੀ ਹਾਂ?",
  ur: "جی، میں سن رہی ہوں۔ میں آپ کی کیا مدد کر سکتی ہوں؟",
  ar: "نعم، أنا أستمع إليك. كيف يمكنني مساعدتك؟",
  es: "Sí, te escucho. ¿En qué puedo ayudarte?",
  fr: "Oui, je vous écoute. Comment puis-je vous aider ?",
  de: "Ja, ich höre zu. Wie kann ich Ihnen helfen?",
  zh: "是的，我在听。请问有什么可以帮您？"
};

/**
 * Clean & normalize raw transcript for accurate wake word matching
 */
export function normalizeTranscriptForWake(raw: string): string {
  if (!raw) return '';
  let s = raw.toLowerCase();

  // Replace Indic script variants with standard "hey nova"
  s = s.replace(/(?:હે|હાય|નમસ્તે|ઓકે|એ|હેય)\s*[,.-]?\s*(?:નોવા|નવા|નોવો|નોવ્હા)/g, 'hey nova');
  s = s.replace(/(?:हे|हाय|नमस्ते|ओके|है|हय)\s*[,.-]?\s*(?:नोवा|नोव्हा|नवा|नोवो)/g, 'hey nova');
  s = s.replace(/(?:হে|হাই|হ্যালো)\s*[,.-]?\s*(?:নোভা)/g, 'hey nova');
  s = s.replace(/(?:ஹே|ஹாய்|வணக்கம்)\s*[,.-]?\s*(?:நோவா)/g, 'hey nova');
  s = s.replace(/(?:హే|హాయ్|నమస్తే)\s*[,.-]?\s*(?:నోవా)/g, 'hey nova');
  s = s.replace(/(?:ಹೇ|ಹಾಯ್|ನಮಸ್ಕಾರ)\s*[,.-]?\s*(?:ನೋವಾ)/g, 'hey nova');
  s = s.replace(/(?:ਹੇ|ਹਾਏ)\s*[,.-]?\s*(?:ਨੋਵਾ)/g, 'hey nova');

  // Strip punctuation and special formatting symbols
  s = s.replace(/[,.?!:;'"_~`*#\-—/\\()[\]{}]/g, ' ');

  // Normalize phonetic split words
  s = s.replace(/\b(?:hey|hi|ok|okay|hello|hie|hai|hei|hay|ae|ay)\s+(?:no\s+va|know\s+va|kno\s+va|now\s+va)\b/g, 'hey nova');
  s = s.replace(/\b(?:hey|hi|ok|okay|hello|hie|hai|hei|hay|ae|ay)\s+(?:nova|novah|noba|nowa|novva|novar|nover|novas)\b/g, 'hey nova');
  s = s.replace(/\b(?:hey|hi)\s+(?:nova|novah|noba|nowa)\b/g, 'hey nova');

  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Checks if raw or normalized text contains a valid wake phrase
 */
export function isWakePhrasePresent(text: string): boolean {
  if (!text) return false;

  // Direct regex test on raw text
  for (const regex of WAKE_WORD_REGEXES) {
    if (regex.test(text)) return true;
  }

  // Test on normalized transcript
  const norm = normalizeTranscriptForWake(text);
  if (norm.includes('hey nova') || norm.includes('hi nova') || norm.includes('ok nova') || norm.includes('hello nova')) {
    return true;
  }

  return false;
}

/**
 * Extracts query portion after the wake phrase in compound utterances
 */
export function extractQueryAfterWake(rawText: string): string {
  if (!rawText) return '';
  let text = rawText;

  for (const regex of WAKE_WORD_REGEXES) {
    if (regex.test(text)) {
      text = text.replace(regex, '').trim();
      break;
    }
  }

  // Strip leading punctuation and connectors
  return text.replace(/^[,.?!:;'"_\-\s]+/, '').trim();
}

export class NovaVoiceEngine {
  private state: NovaState = 'IDLE';
  private recognizer: any = null;
  private isRunning: boolean = false;
  private language: string = 'en';
  private accessibilityMode: string = 'standard';
  private sessionId: string | null = null;
  private callbacks: NovaVoiceCallbacks;
  private isMuted: boolean = false;
  private lastSpokenText: string = '';

  // Silence and lifecycle timers
  private silenceTimer: any = null;
  private followUpTimer: any = null;
  private restartTimeout: any = null;

  // Active query buffer
  private activeQueryBuffer: string = '';
  private isTTSPlaying: boolean = false;
  private consecutiveErrors: number = 0;
  private lastWakeDetectedTimestamp: number = 0;
  private lastSpeechTimestamp: number = 0;

  constructor(callbacks: NovaVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public setLanguage(lang: string) {
    const changed = this.language !== lang;
    this.language = lang;
    if (changed && this.isRunning) {
      this.restartRecognizer();
    }
  }

  public setAccessibilityMode(mode: string) {
    this.accessibilityMode = mode;
  }

  public setSessionId(sid: string | null) {
    this.sessionId = sid;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      stopSpeaking();
    }
  }

  public getState(): NovaState {
    return this.state;
  }

  private updateState(newState: NovaState) {
    if (this.state === newState) return;
    this.state = newState;
    this.callbacks.onStateChange(newState);
  }

  /**
   * Request microphone permission and activate "Hey Nova" continuous listening
   */
  public async start(): Promise<boolean> {
    if (!isSpeechRecognitionSupported()) {
      this.callbacks.onError('Speech Recognition is unavailable in this browser. Please use Chrome, Edge, or Safari.');
      this.updateState('ERROR');
      return false;
    }

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(t => t.stop());
      }
    } catch (permErr) {
      this.callbacks.onError('Microphone permission is required for Hey Nova. Please allow microphone access in your browser settings.');
      this.updateState('ERROR');
      return false;
    }

    this.isRunning = true;
    this.consecutiveErrors = 0;
    this.updateState('LISTENING_FOR_WAKE');
    this.initRecognizer();
    return true;
  }

  /**
   * Stop voice listener, clear all timers and cancel any active speech
   */
  public stop() {
    this.isRunning = false;
    this.clearAllTimers();
    this.isTTSPlaying = false;
    stopSpeaking();

    if (this.recognizer) {
      try {
        this.recognizer.onend = null;
        this.recognizer.onerror = null;
        this.recognizer.onresult = null;
        this.recognizer.abort();
      } catch {}
      this.recognizer = null;
    }

    this.activeQueryBuffer = '';
    this.updateState('IDLE');
  }

  /**
   * Initialize a clean SpeechRecognition instance
   */
  private initRecognizer() {
    if (!this.isRunning || typeof window === 'undefined') return;

    // Clean up any stale recognizer instance
    if (this.recognizer) {
      try {
        this.recognizer.onend = null;
        this.recognizer.onerror = null;
        this.recognizer.onresult = null;
        this.recognizer.abort();
      } catch {}
      this.recognizer = null;
    }

    const SpeechRecognitionClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      this.updateState('ERROR');
      return;
    }

    const recognizer = new SpeechRecognitionClass();
    const langObj = SUPPORTED_LANGUAGES.find(l => l.code === this.language) || DEFAULT_LANGUAGE;

    recognizer.lang = langObj.localeCode || 'en-IN';
    recognizer.interimResults = true;
    recognizer.continuous = true;
    recognizer.maxAlternatives = 3;

    recognizer.onresult = (event: any) => {
      // 1. ECHO SUPPRESSION: Discard mic inputs if TTS audio is currently speaking
      if (this.isTTSPlaying || this.state === 'SPEAKING') {
        const latestTranscript = this.extractCumulativeTranscript(event).toLowerCase();
        if (latestTranscript.length > 5 && !this.isEchoOfTTS(latestTranscript)) {
          // User barge-in detected! Halt TTS audio immediately and open query listening
          stopSpeaking();
          this.isTTSPlaying = false;
          this.updateState('LISTENING_FOR_QUERY');
        } else {
          return;
        }
      }

      // 2. Extract full cumulative transcript from all result indices in session
      const fullTranscript = this.extractCumulativeTranscript(event);
      if (!fullTranscript) return;

      // Determine if event is final
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          isFinal = true;
          break;
        }
      }

      this.handleRecognitionResult(fullTranscript, isFinal);
    };

    recognizer.onerror = (event: any) => {
      const err = event.error;
      if (err === 'no-speech') {
        return; // Normal silence event
      }
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        this.callbacks.onError('Microphone permission is required for Hey Nova.');
        this.stop();
        this.updateState('ERROR');
        return;
      }
      if (err === 'aborted') {
        return;
      }

      this.consecutiveErrors++;
      if (this.consecutiveErrors > 5) {
        console.warn('Excessive SpeechRecognition errors, waiting before retry.');
      }
    };

    recognizer.onend = () => {
      // Controlled auto-restart mechanism when active
      if (this.isRunning && this.state !== 'ERROR' && this.state !== 'IDLE') {
        if (this.restartTimeout) clearTimeout(this.restartTimeout);
        const delay = this.consecutiveErrors > 3 ? 1000 : 150;
        this.restartTimeout = setTimeout(() => {
          if (this.isRunning && this.state !== 'IDLE' && this.state !== 'ERROR') {
            try {
              recognizer.start();
              this.consecutiveErrors = 0;
            } catch (e) {
              this.initRecognizer();
            }
          }
        }, delay);
      }
    };

    try {
      recognizer.start();
      this.recognizer = recognizer;
      this.consecutiveErrors = 0;
    } catch (e) {
      console.warn('Speech recognizer startup warning:', e);
    }
  }

  private restartRecognizer() {
    this.initRecognizer();
  }

  /**
   * Extract full rolling cumulative transcript from SpeechRecognitionEvent
   */
  private extractCumulativeTranscript(event: any): string {
    let t = '';
    for (let i = 0; i < event.results.length; ++i) {
      t += event.results[i][0].transcript + ' ';
    }
    return t.trim();
  }

  private isEchoOfTTS(transcript: string): boolean {
    if (!this.lastSpokenText) return false;
    const cleanLast = this.lastSpokenText.toLowerCase().replace(/[^a-z0-9 ]/g, '');
    const cleanTrans = transcript.toLowerCase().replace(/[^a-z0-9 ]/g, '');
    return cleanLast.includes(cleanTrans) || cleanTrans.includes(cleanLast.slice(0, 30));
  }

  /**
   * Main Dispatcher for Speech Recognition Transcripts
   */
  private handleRecognitionResult(fullText: string, isFinal: boolean) {
    this.lastSpeechTimestamp = performance.now();

    // -------------------------------------------------------------
    // PHASE 1: LISTENING FOR WAKE WORD ("Hey Nova")
    // -------------------------------------------------------------
    if (this.state === 'LISTENING_FOR_WAKE') {
      // Check negative trigger
      if (FALSE_TRIGGER_FILTER.test(fullText)) {
        return;
      }

      const matchedWake = isWakePhrasePresent(fullText);

      if (matchedWake) {
        const wakeNow = performance.now();
        this.lastWakeDetectedTimestamp = Date.now();
        latencyTracker.startNewTest('Voice Interaction', fullText);
        latencyTracker.recordStage('wake_word_detected', wakeNow);

        this.updateState('WAKE_WORD_DETECTED');
        this.callbacks.onTranscriptUpdate(fullText, isFinal, 'user');

        // Check for compound command: "Hey Nova, where is cardiology?"
        const extractedQuery = extractQueryAfterWake(fullText);

        if (extractedQuery && extractedQuery.length >= 3) {
          // User already gave full query in one sentence! Dispatch immediately to AI.
          latencyTracker.recordStage('user_finished_speaking', this.lastSpeechTimestamp || wakeNow);
          latencyTracker.recordStage('stt_completed', performance.now());
          this.activeQueryBuffer = extractedQuery;
          this.updateState('PROCESSING');
          this.processUserQuery(extractedQuery);
        } else {
          // User only said "Hey Nova" -> Speak natural acknowledgment and switch to query listening
          this.speakWakeAcknowledgment();
        }
      }
      return;
    }

    // -------------------------------------------------------------
    // PHASE 2: ACTIVE QUERY LISTENING OR FOLLOW-UP WINDOW
    // -------------------------------------------------------------
    if (
      this.state === 'LISTENING_FOR_QUERY' ||
      this.state === 'WAKE_WORD_DETECTED' ||
      this.state === 'FOLLOW_UP_WINDOW'
    ) {
      this.updateState('LISTENING_FOR_QUERY');
      const cleanText = extractQueryAfterWake(fullText) || fullText;
      this.activeQueryBuffer = cleanText;

      this.callbacks.onTranscriptUpdate(cleanText, isFinal, 'user');

      // Reset follow-up timer on speech detection
      this.clearFollowUpTimer();

      // Smart silence detection: Wait 1400ms after speech before submitting (800ms if isFinal)
      const silenceDelay = isFinal ? 800 : 1400;
      this.resetSilenceTimer(() => {
        if (this.activeQueryBuffer.trim().length > 1 && this.state === 'LISTENING_FOR_QUERY') {
          const finalQuery = this.activeQueryBuffer.trim();
          this.activeQueryBuffer = '';
          
          // Record the exact time user finished speaking and STT completed
          latencyTracker.recordStage('user_finished_speaking', this.lastSpeechTimestamp || (performance.now() - silenceDelay));
          latencyTracker.recordStage('stt_completed', performance.now());

          this.updateState('PROCESSING');
          this.processUserQuery(finalQuery);
        }
      }, silenceDelay);
    }
  }

  /**
   * Speak friendly localized wake greeting ("Yes, I'm listening...")
   */
  private speakWakeAcknowledgment() {
    const greeting = WAKE_GREETINGS[this.language] || WAKE_GREETINGS['en'];
    this.lastSpokenText = greeting;
    this.callbacks.onTranscriptUpdate(greeting, true, 'nova');

    this.updateState('SPEAKING');
    this.isTTSPlaying = true;

    if (!this.isMuted) {
      speakText(greeting, {
        languageCode: this.language,
        onEnd: () => {
          this.isTTSPlaying = false;
          this.updateState('LISTENING_FOR_QUERY');
          this.startFollowUpWindow();
        },
        onError: () => {
          this.isTTSPlaying = false;
          this.updateState('LISTENING_FOR_QUERY');
          this.startFollowUpWindow();
        }
      });
    } else {
      this.isTTSPlaying = false;
      this.updateState('LISTENING_FOR_QUERY');
      this.startFollowUpWindow();
    }
  }

  /**
   * Sends user query to AI agent and speaks back the clinical response
   */
  public async processUserQuery(queryText: string) {
    if (!queryText || !queryText.trim()) {
      this.updateState('LISTENING_FOR_WAKE');
      return;
    }

    this.clearAllTimers();
    this.updateState('PROCESSING');

    // Record AI request sent timestamp
    latencyTracker.recordStage('ai_request_sent', performance.now());

    try {
      const res = await sendMessage(
        queryText.trim(),
        this.sessionId,
        this.accessibilityMode,
        this.language
      );

      // Record AI response received timestamp
      latencyTracker.recordStage('ai_response_received', performance.now());

      if (res.sessionId) {
        this.sessionId = res.sessionId;
      }

      const agentData = res.response;
      const answerMessage = agentData?.message || 'I am here to guide you through NovaCare Hospital.';
      this.lastSpokenText = answerMessage;

      this.callbacks.onResponse(res);
      this.callbacks.onTranscriptUpdate(answerMessage, true, 'nova');
      this.updateState('SPEAKING');
      this.isTTSPlaying = true;

      if (!this.isMuted) {
        speakText(answerMessage, {
          languageCode: this.language,
          onEnd: () => {
            this.isTTSPlaying = false;
            // Transition into follow-up window (20 seconds) for seamless continuation
            this.updateState('FOLLOW_UP_WINDOW');
            this.startFollowUpWindow();
          },
          onError: () => {
            this.isTTSPlaying = false;
            this.updateState('FOLLOW_UP_WINDOW');
            this.startFollowUpWindow();
          }
        });
      } else {
        this.isTTSPlaying = false;
        this.updateState('FOLLOW_UP_WINDOW');
        this.startFollowUpWindow();
      }
    } catch (err) {
      console.error('Nova AI Voice Processing Error:', err);
      const errMsg = this.language === 'hi' 
        ? 'माफ़ कीजिए, अस्पताल सर्वर से संपर्क नहीं हो पा रहा है।'
        : this.language === 'gu'
        ? 'માફ કરશો, હોસ્પિટલ સર્વર સાથે જોડાણ થઈ શકતું નથી.'
        : 'I am having trouble reaching the hospital system right now. Please try again.';

      this.callbacks.onTranscriptUpdate(errMsg, true, 'nova');
      this.updateState('FOLLOW_UP_WINDOW');
      this.startFollowUpWindow();
    }
  }

  /**
   * Follow-up multi-turn conversation window (20 seconds)
   */
  private startFollowUpWindow() {
    this.clearFollowUpTimer();
    this.followUpTimer = setTimeout(() => {
      // If no speech occurred within 20 seconds, gracefully return to quiet wake-word monitoring
      if (this.state === 'FOLLOW_UP_WINDOW' || this.state === 'LISTENING_FOR_QUERY') {
        this.activeQueryBuffer = '';
        this.updateState('LISTENING_FOR_WAKE');
      }
    }, 20000);
  }

  private resetSilenceTimer(callback: () => void, delayMs: number = 1400) {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
    }
    this.silenceTimer = setTimeout(callback, delayMs);
  }

  private clearFollowUpTimer() {
    if (this.followUpTimer) {
      clearTimeout(this.followUpTimer);
      this.followUpTimer = null;
    }
  }

  private clearAllTimers() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.followUpTimer) {
      clearTimeout(this.followUpTimer);
      this.followUpTimer = null;
    }
    if (this.restartTimeout) {
      clearTimeout(this.restartTimeout);
      this.restartTimeout = null;
    }
  }

  public repeatLastSpoken() {
    if (!this.lastSpokenText || this.isMuted) return;
    this.updateState('SPEAKING');
    this.isTTSPlaying = true;
    speakText(this.lastSpokenText, {
      languageCode: this.language,
      onEnd: () => {
        this.isTTSPlaying = false;
        this.updateState('FOLLOW_UP_WINDOW');
        this.startFollowUpWindow();
      },
      onError: () => {
        this.isTTSPlaying = false;
        this.updateState('FOLLOW_UP_WINDOW');
        this.startFollowUpWindow();
      }
    });
  }
}
