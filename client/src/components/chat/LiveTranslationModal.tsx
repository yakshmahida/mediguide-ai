import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Languages, Mic, MicOff, Send, Volume2, RotateCcw,
  X, Check, AlertTriangle, ShieldCheck, User, Stethoscope,
  Trash2, Copy, Sparkles, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import { SUPPORTED_LANGUAGES, type Language } from '../../i18n/languages';
import { useLanguageStore } from '../../store/languageStore';
import { translateText } from '../../lib/api';
import {
  speakText, stopSpeaking, createSpeechRecognizer, isSpeechRecognitionSupported,
  isSpeechSynthesisSupported
} from '../../lib/speech';

interface TranslationMessage {
  id: string;
  sender: 'patient' | 'doctor';
  originalText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  timestamp: string;
  preservedEntities?: string[];
}

export default function LiveTranslationModal({
  isOpen,
  onClose
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { language, t } = useLanguageStore();

  // Patient & Doctor language states
  const [patientLang, setPatientLang] = useState<string>(language || 'hi');
  const [doctorLang, setDoctorLang] = useState<string>('en');

  // Input states
  const [patientInput, setPatientInput] = useState('');
  const [doctorInput, setDoctorInput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);

  // Speech Recognition states
  const [isPatientListening, setIsPatientListening] = useState(false);
  const [isDoctorListening, setIsDoctorListening] = useState(false);
  const patientRecognizerRef = useRef<any>(null);
  const doctorRecognizerRef = useRef<any>(null);

  // Conversation history
  const [messages, setMessages] = useState<TranslationMessage[]>([
    {
      id: 'welcome-1',
      sender: 'doctor',
      originalText: 'Hello! How can I assist you with your health today?',
      translatedText: 'નમસ્તે! આજે હું તમારા સ્વાસ્થ્યમાં તમને કઈ રીતે મદદ કરી શકું?',
      sourceLang: 'en',
      targetLang: 'gu',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  const [activeSpeakingKey, setActiveSpeakingKey] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Keep patient language synced with global language if modal opens
  useEffect(() => {
    if (isOpen && language) {
      setPatientLang(language);
    }
  }, [isOpen, language]);

  // Cleanup speech on modal close or unmount
  useEffect(() => {
    if (!isOpen) {
      stopSpeaking();
      setActiveSpeakingKey(null);
    }
  }, [isOpen]);

  const handleSpeak = (text: string, langCode: string, key: string) => {
    if (activeSpeakingKey === key) {
      stopSpeaking();
      setActiveSpeakingKey(null);
      return;
    }

    setActiveSpeakingKey(key);
    speakText(text, {
      languageCode: langCode,
      onStart: () => {
        setActiveSpeakingKey(key);
      },
      onEnd: () => {
        setActiveSpeakingKey((curr) => (curr === key ? null : curr));
      },
      onError: (err) => {
        console.warn('Speech playback error:', err);
        setActiveSpeakingKey((curr) => (curr === key ? null : curr));
      }
    });
  };

  // Handle Patient Translation Submit
  const handlePatientSubmit = async () => {
    if (!patientInput.trim() || isTranslating) return;

    const text = patientInput.trim();
    setPatientInput('');
    setIsTranslating(true);

    try {
      const res = await translateText(text, patientLang, doctorLang);
      const msgId = `msg-${Date.now()}`;
      const newMsg: TranslationMessage = {
        id: msgId,
        sender: 'patient',
        originalText: text,
        translatedText: res.translatedText,
        sourceLang: patientLang,
        targetLang: doctorLang,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        preservedEntities: res.preservedEntities
      };

      setMessages(prev => [...prev, newMsg]);

      // Automatically speak the doctor's translation if supported
      handleSpeak(res.translatedText, doctorLang, `${msgId}-trans`);
    } catch (err) {
      toast.error('Translation temporarily unavailable. Please verify manually.');
    } finally {
      setIsTranslating(false);
    }
  };

  // Handle Doctor Translation Submit
  const handleDoctorSubmit = async () => {
    if (!doctorInput.trim() || isTranslating) return;

    const text = doctorInput.trim();
    setDoctorInput('');
    setIsTranslating(true);

    try {
      const res = await translateText(text, doctorLang, patientLang);
      const msgId = `msg-${Date.now()}`;
      const newMsg: TranslationMessage = {
        id: msgId,
        sender: 'doctor',
        originalText: text,
        translatedText: res.translatedText,
        sourceLang: doctorLang,
        targetLang: patientLang,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        preservedEntities: res.preservedEntities
      };

      setMessages(prev => [...prev, newMsg]);

      // Automatically speak to patient in patient's language
      handleSpeak(res.translatedText, patientLang, `${msgId}-trans`);
    } catch (err) {
      toast.error('Translation temporarily unavailable. Please verify manually.');
    } finally {
      setIsTranslating(false);
    }
  };

  // Toggle Patient Speech Recognition
  const togglePatientSpeech = () => {
    if (!isSpeechRecognitionSupported()) {
      toast.error('Speech recognition is not supported in this browser');
      return;
    }

    if (isPatientListening) {
      patientRecognizerRef.current?.stop();
      setIsPatientListening(false);
    } else {
      const recognizer = createSpeechRecognizer({
        languageCode: patientLang,
        onResult: (transcript, isFinal) => {
          setPatientInput(transcript);
          if (isFinal) {
            setIsPatientListening(false);
          }
        },
        onError: () => setIsPatientListening(false),
        onEnd: () => setIsPatientListening(false)
      });

      if (recognizer) {
        patientRecognizerRef.current = recognizer;
        recognizer.start();
        setIsPatientListening(true);
      }
    }
  };

  // Toggle Doctor Speech Recognition
  const toggleDoctorSpeech = () => {
    if (!isSpeechRecognitionSupported()) {
      toast.error('Speech recognition is not supported in this browser');
      return;
    }

    if (isDoctorListening) {
      doctorRecognizerRef.current?.stop();
      setIsDoctorListening(false);
    } else {
      const recognizer = createSpeechRecognizer({
        languageCode: doctorLang,
        onResult: (transcript, isFinal) => {
          setDoctorInput(transcript);
          if (isFinal) {
            setIsDoctorListening(false);
          }
        },
        onError: () => setIsDoctorListening(false),
        onEnd: () => setIsDoctorListening(false)
      });

      if (recognizer) {
        doctorRecognizerRef.current = recognizer;
        recognizer.start();
        setIsDoctorListening(true);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#111C1E] border border-slate-200 dark:border-[#20363B] rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#20363B] flex items-center justify-between bg-slate-50/80 dark:bg-[#142326]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#125B50] text-white flex items-center justify-center shadow-md font-bold">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 dark:text-white text-base leading-tight">
                {t('translate.modal_title', 'Live Doctor ↔ Patient Translation')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {t('translate.modal_desc', 'Real-time two-way translation with medical safety preservation.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMessages([])}
              className="p-2 text-slate-400 hover:text-rose-500 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
              title={t('translate.clear_history', 'Clear Conversation')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Language Selection Bar */}
        <div className="px-4 py-3 bg-slate-100/70 dark:bg-[#16292D] border-b border-slate-200 dark:border-[#20363B] grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Patient Language Selector */}
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#125B50] flex-shrink-0" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {t('translate.patient_lang', 'Patient')}:
            </span>
            <select
              value={patientLang}
              onChange={(e) => setPatientLang(e.target.value)}
              className="flex-1 px-3 py-1.5 bg-white dark:bg-[#1C3337] border border-slate-200 dark:border-[#244146] rounded-xl text-xs font-extrabold text-slate-800 dark:text-white focus:ring-2 focus:ring-[#125B50]"
            >
              {SUPPORTED_LANGUAGES.map(l => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </div>

          {/* Doctor Language Selector */}
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-blue-600 flex-shrink-0" />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {t('translate.doctor_lang', 'Doctor')}:
            </span>
            <select
              value={doctorLang}
              onChange={(e) => setDoctorLang(e.target.value)}
              className="flex-1 px-3 py-1.5 bg-white dark:bg-[#1C3337] border border-slate-200 dark:border-[#244146] rounded-xl text-xs font-extrabold text-slate-800 dark:text-white focus:ring-2 focus:ring-[#125B50]"
            >
              {SUPPORTED_LANGUAGES.map(l => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Conversation Transcript Stream */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4 bg-[#F8FAFB] dark:bg-[#0D1719]">
          {messages.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <MessageSquare className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-xs font-bold">Start speaking or typing as Patient or Doctor</p>
              <p className="text-[11px]">Translations will appear in real time with preserved medical units.</p>
            </div>
          ) : (
            messages.map((m) => {
              const isPatient = m.sender === 'patient';
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isPatient ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-4 space-y-2.5 shadow-xs border ${
                      isPatient
                        ? 'bg-white dark:bg-[#142326] border-teal-200 dark:border-teal-800/50 text-slate-800 dark:text-slate-100'
                        : 'bg-blue-50/80 dark:bg-[#162A36] border-blue-200 dark:border-blue-800/50 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between text-[11px] font-bold pb-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="flex items-center gap-1.5">
                        {isPatient ? (
                          <>
                            <User className="w-3.5 h-3.5 text-[#125B50]" />
                            <span className="text-[#125B50] font-black">Patient ({m.sourceLang.toUpperCase()})</span>
                          </>
                        ) : (
                          <>
                            <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
                            <span className="text-blue-600 font-black">Doctor / Staff ({m.sourceLang.toUpperCase()})</span>
                          </>
                        )}
                      </span>
                      <span className="text-slate-400 font-medium">{m.timestamp}</span>
                    </div>

                    {/* Original Text */}
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                        {t('translate.original', 'Original Text')}:
                      </span>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold">{m.originalText}</p>
                        <button
                          type="button"
                          onClick={() => handleSpeak(m.originalText, m.sourceLang, `${m.id}-orig`)}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            activeSpeakingKey === `${m.id}-orig`
                              ? 'bg-teal-600 text-white animate-pulse shadow-xs ring-2 ring-teal-300'
                              : 'text-slate-400 hover:text-[#125B50] hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          aria-label={`Read aloud original in ${m.sourceLang}`}
                          title={activeSpeakingKey === `${m.id}-orig` ? "Stop speech" : "Read aloud original"}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Translated Text */}
                    <div className="space-y-1 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] uppercase font-extrabold text-[#125B50] dark:text-teal-400 block tracking-wider">
                        {t('translate.translated', 'Clinical Translation')} ({m.targetLang.toUpperCase()}):
                      </span>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-relaxed">
                          {m.translatedText}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleSpeak(m.translatedText, m.targetLang, `${m.id}-trans`)}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            activeSpeakingKey === `${m.id}-trans`
                              ? 'bg-[#125B50] text-white animate-pulse shadow-xs ring-2 ring-teal-300'
                              : 'text-[#125B50] hover:bg-teal-50 dark:hover:bg-teal-900/40'
                          }`}
                          aria-label={`Read aloud translation in ${m.targetLang}`}
                          title={activeSpeakingKey === `${m.id}-trans` ? "Stop speech" : "Read aloud translation"}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Preserved Entities Badge if any */}
                    {m.preservedEntities && m.preservedEntities.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-1">
                        {m.preservedEntities.map((ent, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800"
                          >
                            Preserved: {ent}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Safety Disclaimer Banner */}
        <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/30 border-t border-amber-200 dark:border-amber-900/50 flex items-center gap-2 text-[11px] text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{t('translate.disclaimer', 'AI-assisted medical translation — verify clinical specifics with medical staff.')}</span>
        </div>

        {/* Dual Input Panels: Patient & Doctor */}
        <div className="p-4 bg-white dark:bg-[#142326] border-t border-slate-200 dark:border-[#20363B] grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Patient Input Area */}
          <div className="p-3 bg-teal-50/60 dark:bg-[#16292D] rounded-2xl border border-teal-100 dark:border-teal-900/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#125B50] flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Patient ({patientLang.toUpperCase()})
              </span>
              <button
                onClick={togglePatientSpeech}
                className={`p-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition-all ${
                  isPatientListening
                    ? 'bg-rose-500 text-white border-rose-600 animate-pulse'
                    : 'bg-white dark:bg-[#1C3337] text-slate-700 dark:text-slate-200 border-slate-200'
                }`}
                title="Hold or Click to Speak"
              >
                {isPatientListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#125B50]" />}
                <span>{isPatientListening ? 'Listening...' : 'Speak'}</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={patientInput}
                onChange={(e) => setPatientInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handlePatientSubmit()}
                placeholder={t('translate.patient_placeholder', 'Patient speaks or types in native language...')}
                className="flex-1 px-3 py-2 bg-white dark:bg-[#1C3337] border border-slate-200 dark:border-[#244146] rounded-xl text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#125B50]"
              />
              <button
                onClick={handlePatientSubmit}
                disabled={!patientInput.trim() || isTranslating}
                className="px-3.5 py-2 bg-[#125B50] text-white rounded-xl text-xs font-bold hover:bg-[#0E483F] disabled:opacity-50 transition-all shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Doctor Input Area */}
          <div className="p-3 bg-blue-50/60 dark:bg-[#162836] rounded-2xl border border-blue-100 dark:border-blue-900/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-blue-600 flex items-center gap-1.5">
                <Stethoscope className="w-3.5 h-3.5" /> Doctor ({doctorLang.toUpperCase()})
              </span>
              <button
                onClick={toggleDoctorSpeech}
                className={`p-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition-all ${
                  isDoctorListening
                    ? 'bg-rose-500 text-white border-rose-600 animate-pulse'
                    : 'bg-white dark:bg-[#1C3337] text-slate-700 dark:text-slate-200 border-slate-200'
                }`}
                title="Doctor Speak"
              >
                {isDoctorListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-blue-600" />}
                <span>{isDoctorListening ? 'Listening...' : 'Speak'}</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={doctorInput}
                onChange={(e) => setDoctorInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleDoctorSubmit()}
                placeholder={t('translate.doctor_placeholder', 'Doctor speaks or types in English...')}
                className="flex-1 px-3 py-2 bg-white dark:bg-[#1C3337] border border-slate-200 dark:border-[#244146] rounded-xl text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                onClick={handleDoctorSubmit}
                disabled={!doctorInput.trim() || isTranslating}
                className="px-3.5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 disabled:opacity-50 transition-all shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
