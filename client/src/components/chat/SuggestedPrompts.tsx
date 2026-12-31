import React from 'react';
import { motion } from 'framer-motion';
import { useLanguageStore } from '../../store/languageStore';

interface SuggestedPromptsProps {
  prompts?: string[];
  onSelect?: (prompt: string) => void;
  onSelectPrompt?: (prompt: string) => void;
}

export default function SuggestedPrompts({ prompts = [], onSelect, onSelectPrompt }: SuggestedPromptsProps) {
  const { t } = useLanguageStore();

  const DEFAULT_PROMPT_ITEMS = [
    { key: 'prompt.mri', text: t('prompt.mri', 'I need an MRI scan') },
    { key: 'prompt.cardiology', text: t('prompt.cardiology', 'Where is Cardiology?') },
    { key: 'prompt.blood_test', text: t('prompt.blood_test', 'I need a blood test') },
    { key: 'prompt.appointment', text: t('prompt.appointment', 'I have an appointment today') },
    { key: 'prompt.pharmacy', text: t('prompt.pharmacy', 'Where is the pharmacy?') },
    { key: 'prompt.bill', text: t('prompt.bill', 'I need to pay my bill') },
    { key: 'prompt.wheelchair', text: t('prompt.wheelchair', 'Wheelchair accessible route') },
    { key: 'prompt.emergency', text: t('prompt.emergency', 'Emergency trauma desk') },
  ];

  const handleSelect = (prompt: string) => {
    if (onSelect) onSelect(prompt);
    if (onSelectPrompt) onSelectPrompt(prompt);
  };

  const displayPrompts = prompts.length > 0 
    ? prompts 
    : DEFAULT_PROMPT_ITEMS.map(item => item.text);

  return (
    <div className="px-2 pb-2">
      <div className="flex flex-wrap gap-1.5">
        {displayPrompts.slice(0, 6).map((prompt, i) => (
          <motion.button
            key={prompt}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            onClick={() => handleSelect(prompt)}
            className="px-3 py-1 bg-[#E0ECDE]/60 dark:bg-[#1C3337] border border-[#CDE0C9] dark:border-[#244146] text-[#2C6975] dark:text-[#CDE0C9] text-xs font-semibold rounded-full
                       hover:border-[#68B2A0] hover:bg-[#CDE0C9] dark:hover:bg-[#244146] hover:text-[#153238] dark:hover:text-white transition-all duration-150
                       whitespace-nowrap shadow-xs cursor-pointer"
          >
            {prompt}
          </motion.button>
        ))}
      </div>
    </div>
  );
}
