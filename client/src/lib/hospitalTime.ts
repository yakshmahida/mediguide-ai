import { useState, useEffect } from 'react';
import type { Department } from '../types';

export const HOSPITAL_TIMEZONE = 'Asia/Kolkata';

export interface HospitalTime {
  hour: number;
  minute: number;
  second: number;
  weekday: string; // 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'
  isWeekend: boolean;
  totalMinutes: number;
  formattedTime: string;
}

/**
 * Returns the current time in the hospital's timezone (Asia/Kolkata)
 */
export function getHospitalTime(customDate?: Date): HospitalTime {
  const date = customDate || new Date();

  // Use Intl format to get the exact time parts in Asia/Kolkata timezone
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: HOSPITAL_TIMEZONE,
    hour12: false,
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric'
  });

  const parts = formatter.formatToParts(date);
  let hour = 0;
  let minute = 0;
  let second = 0;
  let weekday = 'Mon';

  for (const part of parts) {
    if (part.type === 'hour') hour = parseInt(part.value, 10) % 24;
    if (part.type === 'minute') minute = parseInt(part.value, 10);
    if (part.type === 'second') second = parseInt(part.value, 10);
    if (part.type === 'weekday') weekday = part.value;
  }

  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const totalMinutes = hour * 60 + minute;

  const displayFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: HOSPITAL_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });

  return {
    hour,
    minute,
    second,
    weekday,
    isWeekend,
    totalMinutes,
    formattedTime: displayFormatter.format(date)
  };
}

/**
 * Parses "HH:mm" (e.g. "08:30" or "20:00") into minutes from midnight (0 - 1439).
 */
function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Determines whether a department is currently Open or Closed in the hospital timezone.
 *
 * Edge cases handled:
 * 1. Exactly opening time => Open
 * 2. Exactly closing time => Closed
 * 3. Before opening => Closed
 * 4. After closing => Closed
 * 5. Overnight shifts (e.g. 22:00 – 06:00) crossing midnight => Open
 * 6. Weekend specific hours vs weekday hours
 * 7. 24/7 departments => Always Open
 */
export function isDepartmentOpen(dept: Department, customDate?: Date): boolean {
  if (!dept) return false;

  // 1. Check if 24/7
  if (dept.is24x7 || dept.hours?.weekdays === '24/7' || dept.id === 'emergency') {
    return true;
  }

  const { isWeekend, totalMinutes: currentMinutes } = getHospitalTime(customDate);

  let openTimeStr: string | null | undefined = dept.openingTime;
  let closeTimeStr: string | null | undefined = dept.closingTime;

  if (isWeekend) {
    // If weekend specific hours configured
    if (dept.weekendOpeningTime && dept.weekendClosingTime) {
      openTimeStr = dept.weekendOpeningTime;
      closeTimeStr = dept.weekendClosingTime;
    } else if (dept.weekendOpeningTime === null && dept.weekendClosingTime === null) {
      // Explicitly closed on weekends (e.g. General Surgery elective clinics)
      return false;
    } else if (dept.hours?.weekends && dept.hours.weekends.toLowerCase().includes('emergency only')) {
      return false;
    }
  }

  const openMinutes = parseTimeToMinutes(openTimeStr);
  const closeMinutes = parseTimeToMinutes(closeTimeStr);

  // If no parseable hours found, fallback to closed
  if (openMinutes === null || closeMinutes === null) {
    return false;
  }

  // Standard Daytime Schedule (e.g., 08:00 to 20:00)
  if (openMinutes < closeMinutes) {
    return currentMinutes >= openMinutes && currentMinutes < closeMinutes;
  }

  // Overnight Schedule (e.g., 22:00 to 06:00, crossing midnight)
  if (openMinutes > closeMinutes) {
    return currentMinutes >= openMinutes || currentMinutes < closeMinutes;
  }

  // If openMinutes === closeMinutes, 24 hours open
  return true;
}

/**
 * Hook that provides live hospital time and re-triggers every second/interval
 * with full cleanup on unmount to avoid memory leaks.
 */
export function useHospitalTime(intervalMs: number = 1000): HospitalTime {
  const [time, setTime] = useState<HospitalTime>(() => getHospitalTime());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(getHospitalTime());
    }, intervalMs);

    return () => clearInterval(timer);
  }, [intervalMs]);

  return time;
}
