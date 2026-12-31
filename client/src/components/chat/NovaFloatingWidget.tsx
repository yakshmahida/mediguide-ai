import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic, MicOff, Volume2, VolumeX, Sparkles, MessageSquare,
  X, ChevronUp, ChevronDown, RotateCcw, AlertCircle, Bot,
  Compass, ArrowRight, ShieldCheck, Square, Send
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { NovaVoiceEngine, type NovaState } from '../../lib/novaVoice';
import { useLanguageStore } from '../../store/languageStore';
import { useAgentStore } from '../../store/agentStore';

export default function NovaFloatingWidget() {
  const { language, t } = useLanguageStore();
  const { accessibilityMode, sessionId, setSessionId, setNavigationPlan } = useAgentStore();
  const navigate = useNavigate();

  const [state, setState] = useState<NovaState>('IDLE');
  const [isMuted, setIsMuted] = useState(false);
  const [userTranscript, setUserTranscript] = useState('');
  const [novaTranscript, setNovaTranscript] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [textQuery, setTextQuery] = useState('');

  const engineRef = useRef<NovaVoiceEngine | null>(null);

  // Initialize Nova voice engine singleton
  useEffect(() => {
    const engine = new NovaVoiceEngine({
      onStateChange: (newState) => {
        setState(newState);
      },
      onTranscriptUpdate: (transcript, isFinal, speaker) => {
        if (speaker === 'user') {
          setUserTranscript(transcript);
        } else {
          setNovaTranscript(transcript);
        }
      },
      onResponse: (res) => {
        if (res.sessionId) setSessionId(res.sessionId);
        if (res.response?.navigationPlan) {
          setNavigationPlan(res.response.navigationPlan);
        }
      },
      onError: (errMsg) => {
        toast.error(errMsg);
      }
    });

    engineRef.current = engine;

    return () => {
      engine.stop();
    };
  }, []);

  // Sync language and accessibility mode
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setLanguage(language);
      engineRef.current.setAccessibilityMode(accessibilityMode);
      engineRef.current.setSessionId(sessionId);
    }
  }, [language, accessibilityMode, sessionId]);

  const handleToggleVoice = async () => {
    if (state === 'IDLE' || state === 'ERROR') {
      setShowPermissionModal(true);
    } else {
      engineRef.current?.stop();
    }
  };

  const handleConfirmStartVoice = async () => {
    setShowPermissionModal(false);
    const ok = await engineRef.current?.start();
    if (ok) {
      toast.success('Nova is listening! Say "Hey Nova" anytime.', { icon: '🎙️' });
    }
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    engineRef.current?.setMuted(nextMute);
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textQuery.trim()) return;
    const q = textQuery.trim();
    setTextQuery('');
    engineRef.current?.processUserQuery(q);
  };

  const isListening = state === 'LISTENING_FOR_QUERY' || state === 'WAKE_WORD_DETECTED';
  const isSpeaking = state === 'SPEAKING';
  const isThinking = state === 'PROCESSING';
  const isWaitingWake = state === 'LISTENING_FOR_WAKE';
  const isFollowUp = state === 'FOLLOW_UP_WINDOW';

  return (
    <>
      {/* Floating Widget Container */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3 pointer-events-auto">
        {/* Expanded Transcript & Controls Card */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="w-80 sm:w-96 bg-white dark:bg-[#122023] border border-slate-200 dark:border-[#22393E] rounded-3xl shadow-2xl p-4 space-y-3.5 backdrop-blur-md"
            >
              {/* Card Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#1E3236]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#0E483F] to-[#125B50] text-white flex items-center justify-center font-black text-xs shadow-xs">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900 dark:text-white leading-tight">
                      {t('nova.widget_title', 'NOVA · Hospital Voice AI')}
                    </h4>
                    <p className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                      {t('nova.widget_subtitle', 'Hands-free "Hey Nova" Assistant')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={handleToggleMute}
                    className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      isMuted
                        ? 'bg-rose-50 text-rose-600 border-rose-200'
                        : 'bg-slate-50 dark:bg-[#1A2E32] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#244146]'
                    }`}
                    title={isMuted ? t('nova.unmute', 'Unmute voice') : t('nova.mute', 'Mute voice')}
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => setExpanded(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Live Transcript Bubble */}
              <div className="max-h-56 overflow-y-auto space-y-2 text-xs">
                {userTranscript && (
                  <div className="p-2.5 rounded-2xl bg-teal-50 dark:bg-[#162A2E] border border-teal-100 dark:border-teal-900/50 text-slate-800 dark:text-teal-100 space-y-0.5">
                    <span className="text-[9px] font-black uppercase text-[#125B50] dark:text-teal-400 block tracking-wider">
                      {t('nova.you_said', 'You said:')}
                    </span>
                    <p className="font-semibold">{userTranscript}</p>
                  </div>
                )}

                {novaTranscript ? (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#142326] border border-slate-200 dark:border-[#22393E] text-slate-900 dark:text-white space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-black uppercase text-teal-600 dark:text-teal-400 tracking-wider flex items-center gap-1">
                        <Bot className="w-3 h-3" /> Nova:
                      </span>
                      {isSpeaking && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      )}
                    </div>
                    <p className="text-xs font-medium leading-relaxed">{novaTranscript}</p>
                  </div>
                ) : (
                  <div className="py-4 text-center text-slate-400 text-xs space-y-1">
                    <p className="font-bold">{t('nova.say_or_type', 'Say "Hey Nova" or type below')}</p>
                    <p className="text-[10px]">{t('nova.type_example', 'Example: "Where is cardiology?" or "What time does it close?"')}</p>
                  </div>
                )}
              </div>

              {/* Text Input Fallback */}
              <form onSubmit={handleTextSubmit} className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  value={textQuery}
                  onChange={(e) => setTextQuery(e.target.value)}
                  placeholder={t('nova.ask_placeholder', 'Ask Nova anything about hospital...')}
                  className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-[#1C3337] border border-slate-200 dark:border-[#244146] rounded-xl text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#125B50]"
                />
                <button
                  type="submit"
                  disabled={!textQuery.trim()}
                  className="p-2 bg-[#125B50] hover:bg-[#0E483F] text-white rounded-xl disabled:opacity-50 transition-all shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Floating Nova Pill Button */}
        <motion.div
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          className="flex items-center gap-2 p-1.5 pl-3.5 bg-[#0A1214] text-white rounded-full shadow-2xl border border-[#1B3035] cursor-pointer hover:border-teal-500/50 transition-all"
          onClick={() => setExpanded(!expanded)}
        >
          {/* Status Glow Orb */}
          <div className="relative flex items-center justify-center flex-shrink-0">
            {isWaitingWake && (
              <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 animate-ping absolute opacity-75" />
            )}
            {(isListening || isFollowUp) && (
              <span className="w-3.5 h-3.5 rounded-full bg-amber-400 animate-ping absolute opacity-75" />
            )}
            {isSpeaking && (
              <span className="w-3.5 h-3.5 rounded-full bg-teal-400 animate-ping absolute opacity-75" />
            )}
            <div className={`w-3 h-3 rounded-full ${
              isWaitingWake ? 'bg-emerald-400' :
              (isListening || isFollowUp) ? 'bg-amber-400 animate-pulse' :
              isThinking ? 'bg-blue-400 animate-spin' :
              isSpeaking ? 'bg-teal-400' : 'bg-slate-500'
            }`} />
          </div>

          {/* Assistant Label & Dynamic State Pill */}
          <div className="flex flex-col pr-1 text-left">
            <span className="text-[11px] font-black tracking-wide text-white leading-tight flex items-center gap-1">
              NOVA AI
            </span>
            <span className="text-[9px] font-bold text-teal-300 leading-none">
              {isWaitingWake ? t('nova.wake_hint', 'Say "Hey Nova"') :
               isListening ? t('nova.listening_status', 'Listening...') :
               isFollowUp ? t('nova.followup_status', 'Listening for follow-up...') :
               isThinking ? t('nova.thinking_status', 'Thinking...') :
               isSpeaking ? t('nova.speaking_status', 'Speaking...') :
               state === 'ERROR' ? t('nova.error_status', 'Mic Error') : t('nova.enable_status', 'Click to Enable')}
            </span>
          </div>

          {/* Toggle Mic Action Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleVoice();
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all shadow-md cursor-pointer ${
              isWaitingWake || isListening || isSpeaking
                ? 'bg-[#125B50] hover:bg-rose-600 text-white'
                : 'bg-white hover:bg-teal-50 text-[#125B50]'
            }`}
            title={state === 'IDLE' ? t('nova.enable_status', 'Enable Hey Nova') : 'Stop Listening'}
          >
            {state === 'IDLE' ? <Mic className="w-4 h-4 text-[#125B50]" /> : <MicOff className="w-4 h-4 text-white" />}
          </button>
        </motion.div>
      </div>

      {/* Explicit Microphone Permission Modal */}
      <AnimatePresence>
        {showPermissionModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-white dark:bg-[#111E21] border border-slate-200 dark:border-[#22393E] rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950 text-[#125B50] dark:text-teal-300 flex items-center justify-center font-bold">
                  <Mic className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    {t('nova.modal_title', 'Enable "Hey Nova" Voice Assistant')}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">{t('nova.modal_subtitle', 'Hands-free Hospital AI Navigation')}</p>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                {t('nova.modal_desc', 'Nova needs microphone access to listen for the wake phrase "Hey Nova". Your voice is processed locally in the browser to detect the wake word and is only sent to clinical routing when you ask a hospital question.')}
              </p>

              <div className="p-3 bg-teal-50/70 dark:bg-[#162A2E] rounded-2xl border border-teal-100 dark:border-teal-900/50 space-y-1.5 text-xs text-[#0E483F] dark:text-teal-200 font-bold">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#125B50]" />
                  <span>{t('nova.modal_feat1', 'Real-time hospital navigation & appointment sync')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#125B50]" />
                  <span>{t('nova.modal_feat2', 'Supports multi-turn questions & natural interruption')}</span>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  onClick={() => setShowPermissionModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {t('nova.modal_cancel', 'Cancel')}
                </button>
                <button
                  onClick={handleConfirmStartVoice}
                  className="flex-1 py-2.5 rounded-xl bg-[#125B50] hover:bg-[#0E483F] text-white text-xs font-black shadow-md cursor-pointer"
                >
                  {t('nova.modal_allow', 'Allow Microphone')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
