import React, { useState, useRef, useEffect } from 'react';
import { Send, Mic, MicOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { isSpeechRecognitionSupported } from '../../lib/speech';
import { useLanguageStore } from '../../store/languageStore';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from '../../i18n/languages';

interface ChatInputProps {
  onSend?: (message: string, isVoice?: boolean) => void;
  onSendMessage?: (message: string, isVoice?: boolean) => void | Promise<void>;
  disabled?: boolean;
  isLoading?: boolean;
  placeholder?: string;
}

export default function ChatInput({ onSend, onSendMessage, disabled, isLoading, placeholder }: ChatInputProps) {
  const { language, t } = useLanguageStore();
  const [value, setValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);

  const langObj = SUPPORTED_LANGUAGES.find(l => l.code === language) || DEFAULT_LANGUAGE;

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = langObj.localeCode || 'en-IN';

    recognition.onstart = () => {
      setIsListening(true);
      setVoiceInterim('');
    };

    recognition.onresult = (event: any) => {
      let currentTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          setValue(prev => (prev ? `${prev} ${transcript}` : transcript).trim());
          setVoiceInterim('');
        } else {
          currentTranscript += transcript;
        }
      }
      if (currentTranscript) {
        setVoiceInterim(currentTranscript);
      }
    };

    recognition.onerror = (event: any) => {
      console.warn('Speech recognition error:', event.error);
      setIsListening(false);
      setVoiceInterim('');
      if (event.error === 'not-allowed') {
        toast.error(t('chat.mic_permission_denied', 'Microphone access was denied. Please allow microphone permissions.'));
      } else if (event.error !== 'no-speech') {
        toast.error(`Voice recognition: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      setVoiceInterim('');
    };

    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.abort();
      } catch {}
    };
  }, [language]);

  const toggleListening = () => {
    if (!isSpeechRecognitionSupported()) {
      toast.error(t('chat.voice_not_supported', 'Voice recognition is not supported in this browser.'));
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
    } else {
      try {
        setValue('');
        setVoiceInterim('');
        recognitionRef.current?.start();
        toast.success(t('chat.mic_active', 'Microphone active — speak your question'));
      } catch (err) {
        console.warn('Error starting speech recognition:', err);
      }
    }
  };

  const handleSend = () => {
    const textToSend = (value.trim() || voiceInterim.trim());
    if (!textToSend || disabled) return;

    const wasVoice = isListening || !!voiceInterim;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
    }

    if (onSendMessage) {
      onSendMessage(textToSend, wasVoice);
    } else if (onSend) {
      onSend(textToSend, wasVoice);
    }
    setValue('');
    setVoiceInterim('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value);
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 120) + 'px';
    }
  };

  useEffect(() => {
    if (!disabled && !isListening) {
      textareaRef.current?.focus();
    }
  }, [disabled, isListening]);

  return (
    <div className="pt-2">
      <div className="space-y-2">
        {/* Active Voice Listening Banner */}
        <AnimatePresence>
          {isListening && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5 flex items-center justify-between text-xs"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
                <span className="font-bold text-rose-700 dark:text-rose-300">
                  {t('chat.listening_label', 'Listening:')}
                </span>
                <span className="text-[#153238] dark:text-white italic">
                  {voiceInterim || value || t('chat.speak_example', 'Speak now (e.g. "Where is Cardiology?", "Need an MRI")')}
                </span>
              </div>
              <button
                onClick={handleSend}
                disabled={!value.trim() && !voiceInterim}
                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                {t('chat.send_voice', 'Send Voice')}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input Box */}
        <div className={`flex items-end gap-2 bg-white dark:bg-[#142427] border rounded-2xl px-3.5 py-2 shadow-subtle transition-all duration-150 ${
          isListening
            ? 'border-rose-500 ring-2 ring-rose-500/20'
            : 'border-[#CDE0C9] dark:border-[#244146] focus-within:border-[#68B2A0] focus-within:ring-2 focus-within:ring-[#68B2A0]/20'
        }`}>
          <textarea
            ref={textareaRef}
            value={value || (isListening ? voiceInterim : '')}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={
              isListening
                ? t('chat.listening_placeholder', 'Listening... Speak your question now')
                : (placeholder || t('chat.ask_placeholder', "Ask for directions or clinical services (e.g., 'Where is MRI?', 'Find Orthopedics counter')..."))
            }
            rows={1}
            className="flex-1 bg-transparent text-xs sm:text-sm font-medium text-[#153238] dark:text-[#F4F8F6] placeholder-[#6B8B91] dark:placeholder-[#8AA8A0] resize-none outline-none py-1 max-h-28 scrollbar-thin leading-relaxed"
          />

          <div className="flex items-center gap-1.5 pb-0.5">
            {/* Voice Input Microphone Button */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={toggleListening}
              title={isListening ? t('chat.stop_mic', 'Stop listening') : t('chat.start_mic', 'Speak with Voice Assistant')}
              className={`p-2 rounded-xl transition-all flex items-center justify-center cursor-pointer ${
                isListening
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'text-[#3B5F66] dark:text-[#CDE0C9] hover:text-[#2C6975] dark:hover:text-white hover:bg-[#E0ECDE]/60 dark:hover:bg-[#1C3337] border border-[#CDE0C9]/60 dark:border-[#244146]'
              }`}
            >
              {isListening ? (
                <MicOff className="w-4 h-4 text-white" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </motion.button>

            {/* Send Button */}
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={handleSend}
              disabled={(!value.trim() && !voiceInterim) || disabled}
              className="p-2 bg-[#2C6975] hover:bg-[#23545E] active:bg-[#1B3D44] text-white rounded-xl disabled:opacity-35 disabled:cursor-not-allowed transition-all shadow-sm flex items-center justify-center cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </motion.button>
          </div>
        </div>

        {/* Footer Hint */}
        <div className="px-1 flex items-center justify-between text-[10px] font-semibold text-[#6B8B91] dark:text-[#8AA8A0]">
          <span>{t('chat.input_hint', 'Press Enter to send · Click Mic for Voice Input')}</span>
          <span className="hidden sm:inline text-[#68B2A0]">{t('header.system_title', 'MediGuide AI')}</span>
        </div>
      </div>
    </div>
  );
}
