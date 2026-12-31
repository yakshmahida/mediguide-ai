import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Volume2, VolumeX, Play, Pause, RotateCcw, Square,
  Sparkles, Mic, Bot, ShieldCheck, AlertCircle, Headphones
} from 'lucide-react';
import { useLanguageStore } from '../../store/languageStore';
import {
  speakText, pauseSpeaking, resumeSpeaking, stopSpeaking,
  isSpeaking, isPaused, isSpeechSynthesisSupported
} from '../../lib/speech';

export type AssistantState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface FemaleAvatarProps {
  state?: AssistantState;
  lastMessage?: string;
  autoSpeak?: boolean;
  onToggleAutoSpeak?: (enabled: boolean) => void;
  className?: string;
}

export default function FemaleAvatar({
  state = 'idle',
  lastMessage = '',
  autoSpeak = true,
  onToggleAutoSpeak,
  className = ''
}: FemaleAvatarProps) {
  const { language, t } = useLanguageStore();
  const [internalState, setInternalState] = useState<AssistantState>(state);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isAudioPaused, setIsAudioPaused] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(true);

  // Sync external state changes
  useEffect(() => {
    setInternalState(state);
  }, [state]);

  // Check speech synthesis support on mount
  useEffect(() => {
    setVoiceAvailable(isSpeechSynthesisSupported());
  }, []);

  // Stop any active speech if language changes
  useEffect(() => {
    stopSpeaking();
    setIsAudioPlaying(false);
    setIsAudioPaused(false);
    setInternalState('idle');
  }, [language]);


  const handlePlayVoice = (textToSpeak: string) => {
    if (!voiceAvailable || !textToSpeak) return;

    setInternalState('speaking');
    setIsAudioPlaying(true);
    setIsAudioPaused(false);

    speakText(textToSpeak, {
      languageCode: language,
      onStart: () => {
        setIsAudioPlaying(true);
        setIsAudioPaused(false);
        setInternalState('speaking');
      },
      onEnd: () => {
        setIsAudioPlaying(false);
        setIsAudioPaused(false);
        setInternalState('idle');
      },
      onError: (err) => {
        console.warn('Voice playback warning:', err);
        setIsAudioPlaying(false);
        setIsAudioPaused(false);
        setInternalState('idle');
      }
    });
  };

  const handlePauseResume = () => {
    if (isAudioPlaying) {
      if (isAudioPaused) {
        resumeSpeaking();
        setIsAudioPaused(false);
        setInternalState('speaking');
      } else {
        pauseSpeaking();
        setIsAudioPaused(true);
        setInternalState('idle');
      }
    } else if (lastMessage) {
      handlePlayVoice(lastMessage);
    }
  };

  const handleStopVoice = () => {
    stopSpeaking();
    setIsAudioPlaying(false);
    setIsAudioPaused(false);
    setInternalState('idle');
  };

  const handleReplayVoice = () => {
    if (lastMessage) {
      stopSpeaking();
      handlePlayVoice(lastMessage);
    }
  };

  return (
    <div className={`rounded-2xl border border-slate-200 dark:border-[#20363B] bg-gradient-to-b from-white to-slate-50 dark:from-[#142326] dark:to-[#0F1C1F] p-4 shadow-sm space-y-3.5 ${className}`}>
      {/* Avatar Header & Doctor Badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Virtual Clinical Avatar Face & Animation Frame */}
          <div className="relative w-12 h-12 rounded-2xl overflow-hidden bg-gradient-to-tr from-[#0E483F] to-[#125B50] flex items-center justify-center shadow-md flex-shrink-0 border-2 border-white dark:border-teal-700">
            {/* Visual Avatar Portrait Illustration */}
            <svg
              viewBox="0 0 100 100"
              className="w-full h-full object-cover"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Soft background glow */}
              <circle cx="50" cy="50" r="50" fill="#125B50" />
              <path d="M50 15 C35 15 22 28 22 45 C22 55 27 63 32 68 C35 71 35 78 35 85 L65 85 C65 78 65 71 68 68 C73 63 78 55 78 45 C78 28 65 15 50 15 Z" fill="#283E3B" />
              {/* Neck & Clinical Coat */}
              <path d="M38 75 L62 75 L68 100 L32 100 Z" fill="#E2E8F0" />
              <path d="M42 75 L50 88 L58 75 Z" fill="#0EA5E9" />
              {/* Head / Face */}
              <ellipse cx="50" cy="48" rx="20" ry="24" fill="#F8D3B4" />
              {/* Professional Hair Style */}
              <path d="M30 40 C30 25 38 20 50 20 C62 20 70 25 70 40 C70 45 68 52 68 52 C65 35 60 30 50 30 C40 30 35 35 32 52 C32 52 30 45 30 40 Z" fill="#2C1A1D" />
              {/* Eyes */}
              <ellipse cx="43" cy="47" rx="2.5" ry="3" fill="#1E293B" />
              <ellipse cx="57" cy="47" rx="2.5" ry="3" fill="#1E293B" />
              <circle cx="44" cy="46" r="1" fill="#FFFFFF" />
              <circle cx="58" cy="46" r="1" fill="#FFFFFF" />
              {/* Friendly clinical smile */}
              {internalState === 'speaking' ? (
                <ellipse cx="50" cy="58" rx="4.5" ry="3.5" fill="#C2410C" />
              ) : (
                <path d="M45 57 Q50 61 55 57" stroke="#9A3412" strokeWidth="2" strokeLinecap="round" fill="none" />
              )}
              {/* Stethoscope */}
              <path d="M34 82 C34 95 66 95 66 82" stroke="#0E483F" strokeWidth="3" fill="none" strokeLinecap="round" />
            </svg>

            {/* Speaking / Listening Pulse Rings */}
            {internalState === 'speaking' && (
              <span className="absolute inset-0 rounded-2xl ring-4 ring-emerald-400/60 animate-ping pointer-events-none" />
            )}
            {internalState === 'listening' && (
              <span className="absolute inset-0 rounded-2xl ring-4 ring-amber-400/60 animate-ping pointer-events-none" />
            )}
          </div>

          <div>
            <div className="flex items-center gap-1.5">
              <h4 className="font-extrabold text-slate-900 dark:text-white text-sm leading-tight">
                Dr. Priya · AI Guide
              </h4>
              <span className="px-1.5 py-0.5 rounded-md bg-teal-100 dark:bg-teal-900/60 text-[#125B50] dark:text-teal-300 text-[10px] font-extrabold">
                Virtual Assistant
              </span>
            </div>

            {/* Dynamic Status Text */}
            <div className="flex items-center gap-1.5 mt-0.5">
              {internalState === 'speaking' && (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  {t('assistant.speaking', 'Speaking response...')}
                </span>
              )}
              {internalState === 'listening' && (
                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 text-xs font-bold">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  {t('assistant.listening', 'Listening to speech...')}
                </span>
              )}
              {internalState === 'thinking' && (
                <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 text-xs font-bold">
                  <span className="w-2 h-2 rounded-full bg-blue-500 animate-spin" />
                  {t('assistant.thinking', 'Clinical AI processing...')}
                </span>
              )}
              {internalState === 'idle' && (
                <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 text-xs font-medium">
                  <span className="w-2 h-2 rounded-full bg-teal-600" />
                  {t('assistant.idle', 'Ready to guide you')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Voice Assistant Toggle */}
        <button
          onClick={() => onToggleAutoSpeak && onToggleAutoSpeak(!autoSpeak)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all ${
            autoSpeak
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
          }`}
          title={autoSpeak ? t('assistant.voice_on') : t('assistant.voice_off')}
        >
          {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span className="text-[11px] hidden sm:inline">
            {autoSpeak ? 'Voice ON' : 'Voice OFF'}
          </span>
        </button>
      </div>

      {/* Voice Waveform Animation when Speaking */}
      {internalState === 'speaking' && (
        <div className="flex items-center justify-center gap-1 py-1.5 px-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800">
          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 mr-2 flex items-center gap-1">
            <Headphones className="w-3.5 h-3.5" /> Audio Stream:
          </span>
          {[0.4, 0.8, 0.5, 1, 0.7, 0.9, 0.4, 0.6].map((h, i) => (
            <motion.span
              key={i}
              className="w-1 bg-emerald-600 rounded-full"
              animate={{ height: [4, 18 * h, 4] }}
              transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.08 }}
            />
          ))}
        </div>
      )}

      {/* Audio Controls (Play, Pause, Replay, Stop) */}
      <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-[#1E3236]">
        {/* Play/Pause Button */}
        <button
          onClick={handlePauseResume}
          disabled={!lastMessage || !voiceAvailable}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 bg-[#125B50] hover:bg-[#0E483F] text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
        >
          {isAudioPlaying && !isAudioPaused ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              <span>{t('assistant.pause', 'Pause Voice')}</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>{isAudioPaused ? t('assistant.resume', 'Resume') : t('assistant.read_aloud', 'Read Aloud')}</span>
            </>
          )}
        </button>

        {/* Replay Button */}
        <button
          onClick={handleReplayVoice}
          disabled={!lastMessage || !voiceAvailable}
          className="p-2 bg-slate-100 dark:bg-[#1C3337] hover:bg-slate-200 dark:hover:bg-[#254247] text-slate-700 dark:text-slate-200 rounded-xl transition-all disabled:opacity-50"
          title={t('assistant.replay', 'Replay Audio')}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        {/* Stop Button */}
        <button
          onClick={handleStopVoice}
          disabled={!isAudioPlaying}
          className="p-2 bg-slate-100 dark:bg-[#1C3337] hover:bg-rose-100 hover:text-rose-600 text-slate-700 dark:text-slate-200 rounded-xl transition-all disabled:opacity-50"
          title={t('assistant.stop', 'Stop Voice')}
        >
          <Square className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Graceful Voice Unavailable Alert */}
      {!voiceAvailable && (
        <div className="p-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>{t('assistant.voice_unavailable', 'Voice speech is temporarily unavailable in this browser. Text guidance is active.')}</span>
        </div>
      )}
    </div>
  );
}
