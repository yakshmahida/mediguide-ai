/**
 * NovaCare Voice Assistant - High-Resolution Latency Tracker
 * 
 * Accurately measures:
 * 1. Wake word detected (t_wake_word_detected)
 * 2. User finished speaking (t_user_finished_speaking)
 * 3. Speech-to-text completed (t_stt_completed)
 * 4. AI request sent (t_ai_request_sent)
 * 5. AI response received (t_ai_response_received)
 * 6. TTS request sent (t_tts_request_sent)
 * 7. TTS audio received (t_tts_audio_received)
 * 8. TTS playback started (t_tts_playback_started)
 * 
 * Calculates:
 * - Wake-word detection latency
 * - Speech-to-text latency (User finished speaking → STT completed)
 * - AI processing / Network API latency (AI request sent → AI response received)
 * - TTS generation latency (TTS request sent → TTS audio received)
 * - TTS playback/start latency (TTS audio received → TTS playback started)
 * - Total end-to-end latency (User finished speaking → TTS playback started)
 * - Wake-word to AI response (Hey Nova detected → AI response received)
 * - Wake-word to TTS playback (Hey Nova detected → TTS playback started)
 */

export interface StageTimestamps {
  wake_word_detected?: number;
  wake_word_clock?: string;
  user_finished_speaking?: number;
  user_finished_speaking_clock?: string;
  stt_completed?: number;
  stt_completed_clock?: string;
  ai_request_sent?: number;
  ai_request_sent_clock?: string;
  ai_response_received?: number;
  ai_response_received_clock?: string;
  tts_request_sent?: number;
  tts_request_sent_clock?: string;
  tts_audio_received?: number;
  tts_audio_received_clock?: string;
  tts_playback_started?: number;
  tts_playback_started_clock?: string;
}

export interface LatencyBreakdown {
  wakeWordLatencyMs: number | null;
  speechToTextLatencyMs: number | null;
  aiProcessingLatencyMs: number | null;
  ttsGenerationLatencyMs: number | null;
  ttsStartLatencyMs: number | null;
  totalEndToEndLatencyMs: number | null;
  wakeToAiResponseMs: number | null;
  wakeToTtsPlaybackMs: number | null;
}

export interface LatencyTestRun {
  id: string;
  testNumber: number;
  timestamp: string;
  queryType: string;
  querySummary?: string;
  timestamps: StageTimestamps;
  breakdown: LatencyBreakdown;
  completed: boolean;
}

type LatencyListener = (currentRun: LatencyTestRun | null, history: LatencyTestRun[]) => void;

class LatencyTracker {
  private currentTest: LatencyTestRun | null = null;
  private testHistory: LatencyTestRun[] = [];
  private listeners: Set<LatencyListener> = new Set();
  private testCounter: number = 0;
  private loggedEvents: Set<string> = new Set();

  constructor() {
    // Load persisted history if available in sessionStorage
    if (typeof window !== 'undefined') {
      try {
        const saved = sessionStorage.getItem('novacare_latency_history');
        if (saved) {
          this.testHistory = JSON.parse(saved);
          this.testCounter = this.testHistory.length;
        }
      } catch {}
    }
  }

  public subscribe(listener: LatencyListener): () => void {
    this.listeners.add(listener);
    listener(this.currentTest, this.testHistory);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn(this.currentTest, [...this.testHistory]));
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('novacare_latency_history', JSON.stringify(this.testHistory.slice(-20)));
      } catch {}
    }
  }

  private getFormattedClockTime(): string {
    const now = new Date();
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    return `${now.toTimeString().split(' ')[0]}.${ms}`;
  }

  public startNewTest(queryType: string = 'Voice Interaction', querySummary?: string): string {
    this.testCounter++;
    const testId = `test_${Date.now()}_${this.testCounter}`;
    this.loggedEvents.clear();

    this.currentTest = {
      id: testId,
      testNumber: this.testCounter,
      timestamp: new Date().toISOString(),
      queryType,
      querySummary: querySummary ? querySummary.slice(0, 30) + '...' : undefined,
      timestamps: {},
      breakdown: {
        wakeWordLatencyMs: null,
        speechToTextLatencyMs: null,
        aiProcessingLatencyMs: null,
        ttsGenerationLatencyMs: null,
        ttsStartLatencyMs: null,
        totalEndToEndLatencyMs: null,
        wakeToAiResponseMs: null,
        wakeToTtsPlaybackMs: null,
      },
      completed: false,
    };

    this.notify();
    return testId;
  }

  public recordStage(stage: keyof StageTimestamps, customTime?: number, testId?: string) {
    if (!this.currentTest && (stage === 'wake_word_detected' || stage === 'user_finished_speaking' || stage === 'ai_request_sent')) {
      this.startNewTest('Voice Utterance');
    }

    if (!this.currentTest) return;
    if (testId && this.currentTest.id !== testId) return;

    // Prevent duplicate event logging for the same test stage
    const eventKey = `${this.currentTest.id}:${stage}`;
    if (this.loggedEvents.has(eventKey)) return;
    this.loggedEvents.add(eventKey);

    const nowHighRes = customTime || performance.now();
    const clock = this.getFormattedClockTime();

    (this.currentTest.timestamps as any)[stage] = nowHighRes;
    (this.currentTest.timestamps as any)[`${stage}_clock`] = clock;

    this.calculateBreakdown(this.currentTest);

    // Finalize test when TTS playback starts or on completion
    if (stage === 'tts_playback_started') {
      this.currentTest.completed = true;
      // Add to history if not already present
      const existingIdx = this.testHistory.findIndex(t => t.id === this.currentTest!.id);
      if (existingIdx >= 0) {
        this.testHistory[existingIdx] = { ...this.currentTest };
      } else {
        this.testHistory.push({ ...this.currentTest });
      }
    }

    this.notify();
  }

  private calculateBreakdown(test: LatencyTestRun) {
    const ts = test.timestamps;

    // 1. Wake word latency (e.g. from recognizer first match)
    if (ts.wake_word_detected && ts.user_finished_speaking) {
      test.breakdown.wakeWordLatencyMs = Math.max(0, Math.round(ts.user_finished_speaking - ts.wake_word_detected));
    }

    // 2. Speech to Text latency: User finished speaking -> STT completed
    if (ts.user_finished_speaking && ts.stt_completed) {
      test.breakdown.speechToTextLatencyMs = Math.max(0, Math.round(ts.stt_completed - ts.user_finished_speaking));
    }

    // 3. AI Processing / Network latency: AI request sent -> AI response received
    if (ts.ai_request_sent && ts.ai_response_received) {
      test.breakdown.aiProcessingLatencyMs = Math.max(0, Math.round(ts.ai_response_received - ts.ai_request_sent));
    }

    // 4. TTS Generation latency: TTS request sent -> TTS audio received
    if (ts.tts_request_sent && ts.tts_audio_received) {
      test.breakdown.ttsGenerationLatencyMs = Math.max(0, Math.round(ts.tts_audio_received - ts.tts_request_sent));
    }

    // 5. TTS Playback start latency: TTS audio received -> TTS playback started
    if (ts.tts_audio_received && ts.tts_playback_started) {
      test.breakdown.ttsStartLatencyMs = Math.max(0, Math.round(ts.tts_playback_started - ts.tts_audio_received));
    }

    // 6. TOTAL End-to-End Latency: User finished speaking -> TTS playback started
    if (ts.user_finished_speaking && ts.tts_playback_started) {
      test.breakdown.totalEndToEndLatencyMs = Math.max(0, Math.round(ts.tts_playback_started - ts.user_finished_speaking));
    } else if (ts.stt_completed && ts.tts_playback_started) {
      // Fallback if user_finished_speaking wasn't explicitly captured
      test.breakdown.totalEndToEndLatencyMs = Math.max(0, Math.round(ts.tts_playback_started - ts.stt_completed));
    }

    // 7. Wake word -> AI response received
    if (ts.wake_word_detected && ts.ai_response_received) {
      test.breakdown.wakeToAiResponseMs = Math.max(0, Math.round(ts.ai_response_received - ts.wake_word_detected));
    }

    // 8. Wake word -> TTS playback started
    if (ts.wake_word_detected && ts.tts_playback_started) {
      test.breakdown.wakeToTtsPlaybackMs = Math.max(0, Math.round(ts.tts_playback_started - ts.wake_word_detected));
    }
  }

  public getCurrentTest(): LatencyTestRun | null {
    return this.currentTest;
  }

  public getHistory(): LatencyTestRun[] {
    return [...this.testHistory];
  }

  public clearHistory() {
    this.testHistory = [];
    this.currentTest = null;
    this.testCounter = 0;
    this.loggedEvents.clear();
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem('novacare_latency_history');
      } catch {}
    }
    this.notify();
  }

  public getSummaryStats() {
    const completed = this.testHistory.filter(t => t.breakdown.totalEndToEndLatencyMs !== null);
    if (completed.length === 0) {
      return {
        count: 0,
        avgTotalMs: 0,
        minTotalMs: 0,
        maxTotalMs: 0,
        avgAiMs: 0,
        avgTtsMs: 0,
        avgSttMs: 0,
      };
    }

    const totals = completed.map(t => t.breakdown.totalEndToEndLatencyMs!);
    const aiTimes = completed.map(t => t.breakdown.aiProcessingLatencyMs).filter((n): n is number => n !== null);
    const ttsTimes = completed.map(t => (t.breakdown.ttsGenerationLatencyMs || 0) + (t.breakdown.ttsStartLatencyMs || 0)).filter((n): n is number => n > 0);
    const sttTimes = completed.map(t => t.breakdown.speechToTextLatencyMs).filter((n): n is number => n !== null);

    const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

    return {
      count: completed.length,
      avgTotalMs: Math.round(sum(totals) / totals.length),
      minTotalMs: Math.min(...totals),
      maxTotalMs: Math.max(...totals),
      avgAiMs: aiTimes.length ? Math.round(sum(aiTimes) / aiTimes.length) : 0,
      avgTtsMs: ttsTimes.length ? Math.round(sum(ttsTimes) / ttsTimes.length) : 0,
      avgSttMs: sttTimes.length ? Math.round(sum(sttTimes) / sttTimes.length) : 0,
    };
  }
}

export const latencyTracker = new LatencyTracker();
