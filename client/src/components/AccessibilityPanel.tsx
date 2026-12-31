import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useAgentStore } from '../store/agentStore';
import type { AccessibilityMode } from '../types';

const modes: { id: AccessibilityMode; label: string; icon: string; description: string }[] = [
  { id: 'standard', label: 'Standard', icon: '🚶', description: 'Default navigation' },
  { id: 'wheelchair', label: 'Wheelchair', icon: '♿', description: 'Elevator-only, wide corridors' },
  { id: 'elderly', label: 'Elderly', icon: '🧓', description: 'Slower pace, elevator priority' },
  { id: 'child', label: 'Child', icon: '👶', description: "Child-friendly areas" },
  { id: 'limited_mobility', label: 'Limited Mobility', icon: '🦽', description: 'Elevator priority, ramps' },
];

export default function AccessibilityPanel() {
  const { accessibilityMode, setAccessibilityMode } = useAgentStore();
  const [expanded, setExpanded] = useState(false);
  const current = modes.find(m => m.id === accessibilityMode) || modes[0];

  return (
    <div className="px-4 pb-3">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 text-xs text-gray-500 hover:text-gray-700 transition-colors"
      >
        <span className="text-base">{current.icon}</span>
        <span className="font-medium">{current.label} Mode</span>
        <span className="text-gray-300">·</span>
        <span className="text-primary-500 underline underline-offset-2">Change</span>
      </button>

      {expanded && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mt-2 grid grid-cols-2 gap-1.5 bg-white border border-gray-100 rounded-xl p-2 shadow-card"
        >
          {modes.map(mode => (
            <button
              key={mode.id}
              onClick={() => { setAccessibilityMode(mode.id); setExpanded(false); }}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition-all duration-150 ${
                accessibilityMode === mode.id
                  ? 'bg-primary-50 border border-primary-200 text-primary-700'
                  : 'hover:bg-gray-50 text-gray-700'
              }`}
            >
              <span className="text-base">{mode.icon}</span>
              <div>
                <div className="text-[11px] font-semibold">{mode.label}</div>
                <div className="text-[10px] text-gray-400 leading-tight">{mode.description}</div>
              </div>
            </button>
          ))}
        </motion.div>
      )}
    </div>
  );
}
