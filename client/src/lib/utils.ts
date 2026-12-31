import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

export function getFloorLabel(floor: number): string {
  if (floor === 0) return 'Ground Floor';
  if (floor === 1) return '1st Floor';
  if (floor === 2) return '2nd Floor';
  if (floor === 3) return '3rd Floor';
  return `${floor}th Floor`;
}

export function getQueueStatusColor(status: string): string {
  const colors: Record<string, string> = {
    low: 'text-green-600 bg-green-50 border-green-100',
    moderate: 'text-yellow-600 bg-yellow-50 border-yellow-100',
    busy: 'text-orange-600 bg-orange-50 border-orange-100',
    very_busy: 'text-red-600 bg-red-50 border-red-100',
    immediate: 'text-red-700 bg-red-100 border-red-200',
  };
  return colors[status] || 'text-gray-600 bg-gray-50 border-gray-100';
}

export function getQueueStatusIcon(status: string): string {
  const icons: Record<string, string> = {
    low: '🟢', moderate: '🟡', busy: '🟠', very_busy: '🔴', immediate: '🚨',
  };
  return icons[status] || '⚪';
}

export function getQueueStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    low: 'Short Wait', moderate: 'Moderate', busy: 'Busy', very_busy: 'Very Busy', immediate: 'Immediate',
  };
  return labels[status] || status;
}

export function formatMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/^### (.*$)/gm, '<h3 class="font-semibold text-base mt-2 mb-1">$1</h3>')
    .replace(/^## (.*$)/gm, '<h2 class="font-bold text-lg mt-3 mb-1">$1</h2>')
    .replace(/^\* (.*$)/gm, '<li class="flex gap-2"><span>•</span><span>$1</span></li>')
    .replace(/^(\d+)\. (.*$)/gm, '<li class="flex gap-2"><span class="font-semibold text-primary-600">$1.</span><span>$2</span></li>')
    .replace(/^→ (.*$)/gm, '<div class="flex gap-2 items-start"><span class="text-primary-500">→</span><span>$1</span></div>')
    .replace(/\n\n/g, '</p><p class="mt-2">')
    .replace(/\n/g, '<br/>');
}

export function getStepIcon(type: string): string {
  const icons: Record<string, string> = {
    entrance: '🚪', walk: '🚶', elevator: '🛗', stairs: '🪜',
    counter: '🎫', destination: '📍', emergency: '🚨',
  };
  return icons[type] || '📍';
}

export function getStepClass(type: string): string {
  const classes: Record<string, string> = {
    entrance: 'step-entrance', walk: 'step-walk', elevator: 'step-elevator',
    stairs: 'step-stairs', counter: 'step-counter', destination: 'step-destination', emergency: 'step-emergency',
  };
  return classes[type] || 'step-walk';
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '…';
}

/**
 * Safe Clipboard Copy utility with Anti-Pastejacking protection
 * Strips zero-width invisible unicode characters, terminal escape codes, and unexpected control chars
 */
export async function safeCopyToClipboard(rawText: string): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.clipboard) return false;
  try {
    const sanitized = rawText
      .replace(/[\u200B-\u200D\uFEFF\u202A-\u202E\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\x1b\[[0-9;]*m/g, '');
    await navigator.clipboard.writeText(sanitized);
    return true;
  } catch (err) {
    console.warn('Clipboard write failed:', err);
    return false;
  }
}
