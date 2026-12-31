import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, X, Play, RefreshCw, Trash2, ChevronDown, ChevronUp,
  Clock, Gauge, ArrowRight, ShieldCheck, AlertCircle, Sparkles, CheckCircle2
} from 'lucide-react';
import { latencyTracker, type LatencyTestRun } from '../../lib/latencyTracker';
import { sendMessage } from '../../lib/api';
import { speakText, stopSpeaking } from '../../lib/speech';

export default function LatencyTestPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [currentTest, setCurrentTest] = useState<LatencyTestRun | null>(null);
  const [history, setHistory] = useState<LatencyTestRun[]>([]);
  const [isRunningSuite, setIsRunningSuite] = useState(false);
  const [currentRunningIndex, setCurrentRunningIndex] = useState(0);

  useEffect(() => {
    const unsubscribe = latencyTracker.subscribe((cur, hist) => {
      setCurrentTest(cur);
      setHistory(hist);
    });
    return () => unsubscribe();
  }, []);

  const stats = latencyTracker.getSummaryStats();

  const sampleQueries = [
    { label: 'Cardiology Navigation', query: 'Where is Cardiology?' },
    { label: 'Hospital Timings', query: 'What are the hospital operating hours?' },
    { label: 'Diagnostic ECG Test', query: 'How do I get an ECG test done?' },
    { label: 'Find Specialist Doctor', query: 'Find Dr. Suresh Kumar in Cardiology' },
    { label: 'Central Pharmacy Location', query: 'Where is the hospital pharmacy located?' },
  ];

  const runSingleAutomatedTest = async (queryText: string, testName: string) => {
    // 1. Wake word detected
    const t0 = performance.now();
    const testId = latencyTracker.startNewTest(`Automated Test: ${testName}`, queryText);
    latencyTracker.recordStage('wake_word_detected', t0, testId);

    // Simulated speech chunk duration: realistic speaking interval ~1200ms
    await new Promise(r => setTimeout(r, 1200));

    // 2. User finished speaking
    const tUserFinished = performance.now();
    latencyTracker.recordStage('user_finished_speaking', tUserFinished, testId);

    // 3. Speech to Text finalized
    await new Promise(r => setTimeout(r, 150)); // SpeechRecognition interim to final debounce
    latencyTracker.recordStage('stt_completed', performance.now(), testId);

    // 4. AI Request Sent
    const tAiReq = performance.now();
    latencyTracker.recordStage('ai_request_sent', tAiReq, testId);

    try {
      const res = await sendMessage(queryText, null, 'standard', 'en');
      
      // 5. AI Response Received
      const tAiRes = performance.now();
      latencyTracker.recordStage('ai_response_received', tAiRes, testId);

      const answerMessage = res.response?.message || 'Navigation plan ready.';

      // 6, 7, 8. TTS Request -> Audio Received -> Playback Started (via speakText)
      await new Promise<void>((resolve) => {
        speakText(answerMessage, {
          languageCode: 'en',
          onStart: () => {
            // Stop speaking after audio begins so test proceeds without loud endless chatter
            setTimeout(() => {
              stopSpeaking();
              resolve();
            }, 600);
          },
          onError: () => resolve(),
          onEnd: () => resolve()
        });

        // Safety fallback if audio autoplay is delayed
        setTimeout(resolve, 4000);
      });
    } catch (e) {
      console.error('Latency test run error:', e);
    }
  };

  const runFiveTestSuite = async () => {
    if (isRunningSuite) return;
    setIsRunningSuite(true);

    for (let i = 0; i < sampleQueries.length; i++) {
      setCurrentRunningIndex(i + 1);
      await runSingleAutomatedTest(sampleQueries[i].query, sampleQueries[i].label);
      // Short pause between consecutive test runs
      await new Promise(r => setTimeout(r, 800));
    }

    setIsRunningSuite(false);
    setCurrentRunningIndex(0);
  };

  const latestTest = currentTest || (history.length > 0 ? history[history.length - 1] : null);
  const bd = latestTest?.breakdown;
  const ts = latestTest?.timestamps;

  // Identify the largest latency stage
  const stageLatencies = [
    { name: 'Speech-to-Text / Silence Debounce', value: bd?.speechToTextLatencyMs || 0 },
    { name: 'AI API Processing / Round-trip', value: bd?.aiProcessingLatencyMs || 0 },
    { name: 'TTS Generation / Stream Fetch', value: bd?.ttsGenerationLatencyMs || 0 },
    { name: 'TTS Audio Playback Startup', value: bd?.ttsStartLatencyMs || 0 },
  ];
  const largestStage = stageLatencies.reduce((prev, curr) => (curr.value > prev.value ? curr : prev), stageLatencies[0]);

  return (
    <>
      {/* Floating Developer Toggle Pill */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 left-6 z-40 flex items-center gap-2 px-3 py-2 bg-slate-900 text-white rounded-full shadow-2xl border border-slate-700 hover:border-teal-400 text-xs font-bold transition-all cursor-pointer group"
        title="Open NovaCare Voice Latency Diagnostic Panel"
      >
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
        <Activity className="w-3.5 h-3.5 text-teal-400" />
        <span className="tracking-wide">Latency Test</span>
        {latestTest?.breakdown.totalEndToEndLatencyMs && (
          <span className="px-1.5 py-0.5 rounded-md bg-teal-950 text-teal-300 font-black text-[10px] border border-teal-800">
            {latestTest.breakdown.totalEndToEndLatencyMs} ms
          </span>
        )}
      </button>

      {/* Slide-out Diagnostic Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            className="fixed bottom-20 left-6 z-50 w-[92vw] sm:w-[580px] max-h-[85vh] overflow-y-auto bg-[#0C1517] text-white border border-[#1E353B] rounded-3xl shadow-2xl p-5 space-y-4 font-sans backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#1E353B]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white flex items-center justify-center font-black shadow-md">
                  <Gauge className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    NovaCare Voice Latency Profiler
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[9px] font-black uppercase tracking-wider border border-amber-500/30">
                      Dev Only
                    </span>
                  </h3>
                  <p className="text-[10px] text-slate-400 font-medium">
                    High-resolution real-event timestamp capture &amp; bottleneck analysis
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => latencyTracker.clearHistory()}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800/60 transition-colors"
                  title="Clear history"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Test Runner Actions */}
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#122023] border border-[#1E353B]">
              <div className="text-[11px] font-medium text-slate-300">
                {isRunningSuite ? (
                  <span className="flex items-center gap-1.5 text-amber-300 font-bold">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Running Test {currentRunningIndex} of 5...
                  </span>
                ) : (
                  <span>Run 5 Real-Pipeline Voice Tests:</span>
                )}
              </div>
              <button
                type="button"
                onClick={runFiveTestSuite}
                disabled={isRunningSuite}
                className="px-3 py-1.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isRunningSuite ? `Testing (${currentRunningIndex}/5)...` : 'Run 5-Test Suite'}</span>
              </button>
            </div>

            {/* Main Latency Panel Breakdown (Current / Latest Run) */}
            <div className="p-4 rounded-2xl bg-[#101C1E] border border-[#1F373D] space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-teal-300">
                <span>LATEST INTERACTION BREAKDOWN</span>
                {latestTest && (
                  <span className="text-[10px] text-slate-400 font-mono">
                    Test #{latestTest.testNumber} · {latestTest.queryType}
                  </span>
                )}
              </div>

              {/* Grid of Key Latency Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-xl bg-[#16282C] border border-[#213F46]">
                  <span className="text-[10px] text-slate-400 block font-semibold">Wake Word:</span>
                  <span className="text-base font-black text-slate-200">
                    {bd?.wakeWordLatencyMs !== null && bd?.wakeWordLatencyMs !== undefined ? `${bd.wakeWordLatencyMs} ms` : '—'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#16282C] border border-[#213F46]">
                  <span className="text-[10px] text-slate-400 block font-semibold">Speech-to-Text:</span>
                  <span className="text-base font-black text-amber-300">
                    {bd?.speechToTextLatencyMs !== null && bd?.speechToTextLatencyMs !== undefined ? `${bd.speechToTextLatencyMs} ms` : '—'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#16282C] border border-[#213F46]">
                  <span className="text-[10px] text-slate-400 block font-semibold">AI Response:</span>
                  <span className="text-base font-black text-cyan-300">
                    {bd?.aiProcessingLatencyMs !== null && bd?.aiProcessingLatencyMs !== undefined ? `${bd.aiProcessingLatencyMs} ms` : '—'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#16282C] border border-[#213F46]">
                  <span className="text-[10px] text-slate-400 block font-semibold">TTS Generation:</span>
                  <span className="text-base font-black text-indigo-300">
                    {bd?.ttsGenerationLatencyMs !== null && bd?.ttsGenerationLatencyMs !== undefined ? `${bd.ttsGenerationLatencyMs} ms` : '—'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#16282C] border border-[#213F46]">
                  <span className="text-[10px] text-slate-400 block font-semibold">TTS Start:</span>
                  <span className="text-base font-black text-purple-300">
                    {bd?.ttsStartLatencyMs !== null && bd?.ttsStartLatencyMs !== undefined ? `${bd.ttsStartLatencyMs} ms` : '—'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#0E3D35] to-[#135A4F] border border-teal-500/40">
                  <span className="text-[10px] text-teal-200 block font-extrabold uppercase">TOTAL:</span>
                  <span className="text-lg font-black text-white">
                    {bd?.totalEndToEndLatencyMs !== null && bd?.totalEndToEndLatencyMs !== undefined ? `${bd.totalEndToEndLatencyMs} ms` : '—'}
                  </span>
                </div>
              </div>

              {/* Extended Measurement Formulations */}
              <div className="pt-2 border-t border-[#1C3237] grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="flex items-center justify-between text-slate-300 bg-[#142326] p-2 rounded-lg border border-[#1F373D]">
                  <span className="text-slate-400">Hey Nova → AI Response:</span>
                  <strong className="text-cyan-300 font-mono">
                    {bd?.wakeToAiResponseMs !== null && bd?.wakeToAiResponseMs !== undefined ? `${bd.wakeToAiResponseMs} ms` : '—'}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-slate-300 bg-[#142326] p-2 rounded-lg border border-[#1F373D]">
                  <span className="text-slate-400">Hey Nova → TTS Playback:</span>
                  <strong className="text-emerald-300 font-mono">
                    {bd?.wakeToTtsPlaybackMs !== null && bd?.wakeToTtsPlaybackMs !== undefined ? `${bd.wakeToTtsPlaybackMs} ms` : '—'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Stage-by-Stage Timestamp Inspection Table */}
            <div className="p-3.5 rounded-2xl bg-[#101C1E] border border-[#1F373D] space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-teal-400" />
                  DETAILED STAGE TIMESTAMPS
                </span>
                <span className="text-[10px] text-slate-400">High-Res Clock</span>
              </div>

              <div className="space-y-1.5 text-xs font-mono">
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">1. Wake word detected:</span>
                  <span className="text-teal-300">{ts?.wake_word_clock || '—'}</span>
                </div>
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">2. User finished speaking:</span>
                  <span className="text-amber-300">{ts?.user_finished_speaking_clock || '—'}</span>
                </div>
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">3. Speech-to-text completed:</span>
                  <span className="text-amber-300">{ts?.stt_completed_clock || '—'}</span>
                </div>
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">4. AI request sent:</span>
                  <span className="text-cyan-300">{ts?.ai_request_sent_clock || '—'}</span>
                </div>
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">5. AI response received:</span>
                  <span className="text-cyan-300">{ts?.ai_response_received_clock || '—'}</span>
                </div>
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">6. TTS request sent:</span>
                  <span className="text-indigo-300">{ts?.tts_request_sent_clock || '—'}</span>
                </div>
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">7. TTS audio received:</span>
                  <span className="text-indigo-300">{ts?.tts_audio_received_clock || '—'}</span>
                </div>
                <div className="flex justify-between p-1.5 rounded bg-[#152528] text-slate-300">
                  <span className="text-slate-400">8. TTS playback started:</span>
                  <span className="text-emerald-400 font-bold">{ts?.tts_playback_started_clock || '—'}</span>
                </div>
              </div>
            </div>

            {/* Gap Analysis Card */}
            {bd && bd.totalEndToEndLatencyMs !== null && (
              <div className="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/30 text-amber-200 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-black text-amber-300">
                  <AlertCircle className="w-4 h-4" />
                  <span>Bottleneck / Latency Gap Analysis</span>
                </div>
                <p className="text-[11px] text-amber-100 font-medium">
                  The largest latency gap is <strong>{largestStage.name}</strong> at <strong>{largestStage.value} ms</strong> ({Math.round(((largestStage.value) / (bd.totalEndToEndLatencyMs || 1)) * 100)}% of total delay).
                </p>
              </div>
            )}

            {/* Multi-Test History Table (at least 5 tests) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>TEST HISTORY &amp; STATISTICAL SUMMARY</span>
                <span className="text-[10px] text-teal-400 font-mono">
                  {history.length} {history.length === 1 ? 'Test' : 'Tests'} Logged
                </span>
              </div>

              {/* Summary Aggregate Stats */}
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2 rounded-xl bg-[#142326] border border-[#1F373D]">
                  <span className="text-[9px] text-slate-400 block font-semibold">Average Latency</span>
                  <span className="font-extrabold text-teal-300 text-sm font-mono">{stats.avgTotalMs} ms</span>
                </div>
                <div className="p-2 rounded-xl bg-[#142326] border border-[#1F373D]">
                  <span className="text-[9px] text-slate-400 block font-semibold">Minimum Latency</span>
                  <span className="font-extrabold text-emerald-400 text-sm font-mono">{stats.minTotalMs} ms</span>
                </div>
                <div className="p-2 rounded-xl bg-[#142326] border border-[#1F373D]">
                  <span className="text-[9px] text-slate-400 block font-semibold">Maximum Latency</span>
                  <span className="font-extrabold text-rose-400 text-sm font-mono">{stats.maxTotalMs} ms</span>
                </div>
                <div className="p-2 rounded-xl bg-[#142326] border border-[#1F373D]">
                  <span className="text-[9px] text-slate-400 block font-semibold">Avg TTS Latency</span>
                  <span className="font-extrabold text-indigo-300 text-sm font-mono">{stats.avgTtsMs} ms</span>
                </div>
              </div>

              {/* History Table */}
              <div className="overflow-x-auto rounded-xl border border-[#1F373D] max-h-48 overflow-y-auto">
                <table className="w-full text-[11px] text-left">
                  <thead className="bg-[#142528] text-slate-400 font-bold border-b border-[#1F373D]">
                    <tr>
                      <th className="p-2">Test #</th>
                      <th className="p-2">Total</th>
                      <th className="p-2">STT</th>
                      <th className="p-2">AI</th>
                      <th className="p-2">TTS</th>
                      <th className="p-2 text-right">Wake→TTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1B2F33] font-mono text-slate-300">
                    {history.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-slate-500 font-sans text-xs">
                          No voice interactions recorded yet. Speak &quot;Hey Nova&quot; or click &quot;Run 5-Test Suite&quot;.
                        </td>
                      </tr>
                    ) : (
                      history.map((t) => (
                        <tr key={t.id} className="hover:bg-[#162A2E] transition-colors">
                          <td className="p-2 font-bold text-white">#{t.testNumber}</td>
                          <td className="p-2 text-teal-300 font-bold">
                            {t.breakdown.totalEndToEndLatencyMs ? `${t.breakdown.totalEndToEndLatencyMs} ms` : '—'}
                          </td>
                          <td className="p-2 text-amber-300">
                            {t.breakdown.speechToTextLatencyMs ? `${t.breakdown.speechToTextLatencyMs} ms` : '—'}
                          </td>
                          <td className="p-2 text-cyan-300">
                            {t.breakdown.aiProcessingLatencyMs ? `${t.breakdown.aiProcessingLatencyMs} ms` : '—'}
                          </td>
                          <td className="p-2 text-indigo-300">
                            {((t.breakdown.ttsGenerationLatencyMs || 0) + (t.breakdown.ttsStartLatencyMs || 0)) > 0
                              ? `${(t.breakdown.ttsGenerationLatencyMs || 0) + (t.breakdown.ttsStartLatencyMs || 0)} ms`
                              : '—'}
                          </td>
                          <td className="p-2 text-right text-emerald-400">
                            {t.breakdown.wakeToTtsPlaybackMs ? `${t.breakdown.wakeToTtsPlaybackMs} ms` : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
