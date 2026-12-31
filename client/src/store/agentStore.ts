import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';
import type { Message, NavigationPlan, JourneyStep, AccessibilityMode } from '../types';

interface AgentStore {
  // Session
  sessionId: string | null;
  setSessionId: (id: string) => void;
  clearSession: () => void;

  // Messages
  messages: Message[];
  addMessage: (msg: Omit<Message, 'id'>) => void;
  clearMessages: () => void;
  setMessageLoading: (id: string, loading: boolean) => void;

  // Navigation Plan
  navigationPlan: NavigationPlan | null;
  setNavigationPlan: (plan: NavigationPlan | null) => void;
  completedSteps: Set<number>;
  toggleStepComplete: (stepNumber: number) => void;

  // Journey
  journeySteps: JourneyStep[];
  setJourneySteps: (steps: JourneyStep[]) => void;
  updateJourneyStep: (id: string, status: JourneyStep['status']) => void;

  // Accessibility
  accessibilityMode: AccessibilityMode;
  setAccessibilityMode: (mode: AccessibilityMode) => void;

  // UI State
  isEmergencyMode: boolean;
  setEmergencyMode: (val: boolean) => void;
  activeFloor: number;
  setActiveFloor: (floor: number) => void;
  highlightedDepartment: string | null;
  setHighlightedDepartment: (id: string | null) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}

const DEFAULT_JOURNEY: JourneyStep[] = [
  { id: 'registration', title: 'Registration', description: 'Get your OPD card', status: 'upcoming', location: 'Ground Floor, Counter R1-R8' },
  { id: 'department', title: 'Department', description: 'Visit the department or doctor', status: 'upcoming', location: 'As guided by agent' },
  { id: 'diagnostic', title: 'Diagnostic / Test', description: 'Complete prescribed tests', status: 'upcoming', location: 'Diagnostic Block' },
  { id: 'pharmacy', title: 'Pharmacy', description: 'Collect medicines', status: 'upcoming', location: 'Ground Floor, Counter PH1' },
  { id: 'billing', title: 'Billing', description: 'Complete payment', status: 'upcoming', location: 'Ground Floor, Counter B1' },
];

export const useAgentStore = create<AgentStore>()(
  persist(
    (set) => ({
      // Session
      sessionId: null,
      setSessionId: (id) => set({ sessionId: id }),
      clearSession: () => set({ sessionId: null, messages: [], navigationPlan: null, completedSteps: new Set() }),

      // Messages
      messages: [],
      addMessage: (msg) => set((state) => ({
        messages: [...state.messages, { ...msg, id: uuidv4() }]
      })),
      clearMessages: () => set({ messages: [] }),
      setMessageLoading: (id, loading) => set((state) => ({
        messages: state.messages.map(m => m.id === id ? { ...m, isLoading: loading } : m)
      })),

      // Navigation Plan
      navigationPlan: null,
      setNavigationPlan: (plan) => set({ navigationPlan: plan, completedSteps: new Set() }),
      completedSteps: new Set(),
      toggleStepComplete: (stepNumber) => set((state) => {
        const next = new Set(state.completedSteps);
        if (next.has(stepNumber)) next.delete(stepNumber); else next.add(stepNumber);
        return { completedSteps: next };
      }),

      // Journey
      journeySteps: DEFAULT_JOURNEY,
      setJourneySteps: (steps) => set({ journeySteps: steps }),
      updateJourneyStep: (id, status) => set((state) => ({
        journeySteps: state.journeySteps.map(s => s.id === id ? { ...s, status } : s)
      })),

      // Accessibility
      accessibilityMode: 'standard',
      setAccessibilityMode: (mode) => set({ accessibilityMode: mode }),

      // UI State
      isEmergencyMode: false,
      setEmergencyMode: (val) => set({ isEmergencyMode: val }),
      activeFloor: 0,
      setActiveFloor: (floor) => set({ activeFloor: floor }),
      highlightedDepartment: null,
      setHighlightedDepartment: (id) => set({ highlightedDepartment: id }),
      sidebarOpen: true,
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
    }),
    {
      name: 'mediguide-session',
      partialize: (state) => ({
        sessionId: state.sessionId,
        messages: state.messages.slice(-20), // persist last 20 messages
        accessibilityMode: state.accessibilityMode,
        journeySteps: state.journeySteps,
      })
    }
  )
);
