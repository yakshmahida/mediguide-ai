import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, User, AlertTriangle, Compass, Volume2, VolumeX } from 'lucide-react';
import type { Message } from '../../types';
import { formatMarkdown } from '../../lib/utils';
import { speakText, stopSpeaking, isSpeechSynthesisSupported } from '../../lib/speech';
import { useLanguageStore } from '../../store/languageStore';
import NavigationCard from "../NavigationCard";

interface MessageBubbleProps {
  message: Message;
  isSpeaking: boolean;
  onToggleSpeech: (msgId: string, text: string) => void;
}

function TypingIndicator() {
  const { t } = useLanguageStore();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      className="flex items-start gap-3 mb-4"
    >
      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2C6975] to-[#68B2A0] flex items-center justify-center flex-shrink-0 shadow-md shadow-[#2C6975]/20 text-white">
        <Bot className="w-4 h-4" />
      </div>
      <div className="bg-white dark:bg-[#142427] border border-[#CDE0C9] dark:border-[#244146] rounded-2xl px-4 py-3 shadow-subtle flex items-center gap-2">
        <div className="flex gap-1.5 py-1">
          <span className="w-2 h-2 bg-[#68B2A0] rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-2 h-2 bg-[#68B2A0] rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-2 h-2 bg-[#68B2A0] rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
        <span className="text-xs text-[#3B5F66] dark:text-[#CDE0C9] ml-1 font-semibold">
          {t('chat.finding_route', 'Finding clinical route & info...')}
        </span>
      </div>
    </motion.div>
  );
}

function MessageBubble({ message, isSpeaking, onToggleSpeech }: MessageBubbleProps) {
  const { t } = useLanguageStore();
  const isUser = message.role === 'user';

  if (message.isLoading) return <TypingIndicator />;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`flex items-start gap-3 mb-5 ${isUser ? 'flex-row-reverse' : ''}`}
    >
      {/* Avatar */}
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 shadow-xs ${
        isUser
          ? 'bg-[#2C6975] text-white border border-[#23545E]'
          : 'bg-gradient-to-br from-[#2C6975] to-[#68B2A0] text-white'
      }`}>
        {isUser
          ? <User className="w-4 h-4" />
          : <Compass className="w-4 h-4" />
        }
      </div>

      <div className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'} max-w-[88%] sm:max-w-[82%]`}>
        {/* Emergency Alert Banner */}
        {message.emergencyMode && (
          <div className="w-full bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 animate-pulse" />
            <span className="text-rose-700 dark:text-rose-300 text-xs font-bold">
              {t('chat.emergency_protocol', 'Emergency guidance protocol active')}
            </span>
          </div>
        )}

        {/* Message Bubble Card */}
        <div className={
          isUser
            ? 'bg-[#2C6975] text-white rounded-2xl rounded-tr-xs px-4 py-3 shadow-sm text-xs sm:text-sm leading-relaxed font-semibold'
            : 'bg-white dark:bg-[#142427] border border-[#CDE0C9] dark:border-[#244146] text-[#153238] dark:text-[#F4F8F6] rounded-2xl rounded-tl-xs px-4.5 py-3.5 shadow-subtle text-xs sm:text-sm leading-relaxed w-full'
        }>
          <div
            className={isUser ? "text-white" : "prose-chat text-[#153238] dark:text-[#F4F8F6]"}
            dangerouslySetInnerHTML={{ __html: formatMarkdown(message.content) }}
          />

          {/* Assistant Voice Controls */}
          {!isUser && isSpeechSynthesisSupported() && (
            <div className="mt-3 pt-2.5 border-t border-[#E0ECDE] dark:border-[#244146] flex items-center justify-between">
              <button
                type="button"
                onClick={() => onToggleSpeech(message.id, message.content)}
                className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  isSpeaking
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 animate-pulse'
                    : 'bg-[#E0ECDE]/60 dark:bg-[#1C3337] hover:bg-[#CDE0C9] text-[#2C6975] dark:text-[#A4D0C2] border border-[#CDE0C9] dark:border-[#244146]'
                }`}
                title={isSpeaking ? t('chat.stop_audio', 'Stop audio') : t('chat.listen_audio', 'Listen to voice answer')}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                    <span>{t('chat.stop_voice', 'Stop Voice')}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#68B2A0]" />
                    <span>{t('chat.listen', 'Listen')}</span>
                  </>
                )}
              </button>
              <span className="text-[10px] font-semibold text-[#6B8B91] dark:text-[#8AA8A0]">
                {t('chat.audio_badge', 'NovaCare Audio Voice')}
              </span>
            </div>
          )}
        </div>

        {/* Navigation Plan Card */}
        {message.navigationPlan && (
          <div className="w-full mt-2">
            <NavigationCard plan={message.navigationPlan} compact />
          </div>
        )}

        {/* Timestamp */}
        <span className="text-[10px] font-medium text-[#6B8B91] dark:text-[#8AA8A0] px-1">
          {new Date(message.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    </motion.div>
  );
}

interface ChatMessagesProps {
  messages: Message[];
  isLoading: boolean;
  onSuggestionClick?: (prompt: string) => void;
}

export default function ChatMessages({ messages, isLoading }: ChatMessagesProps) {
  const { language } = useLanguageStore();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleToggleSpeech = (msgId: string, text: string) => {
    if (speakingMessageId === msgId) {
      stopSpeaking();
      setSpeakingMessageId(null);
    } else {
      stopSpeaking();
      setSpeakingMessageId(msgId);
      speakText(text, {
        languageCode: language,
        onEnd: () => setSpeakingMessageId(null),
        onError: () => setSpeakingMessageId(null),
      });
    }
  };

  return (
    <div className="flex-1 py-2">
      <AnimatePresence>
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            isSpeaking={speakingMessageId === msg.id}
            onToggleSpeech={handleToggleSpeech}
          />
        ))}
        {isLoading && <TypingIndicator key="typing" />}
      </AnimatePresence>
      <div ref={bottomRef} />
    </div>
  );
}
