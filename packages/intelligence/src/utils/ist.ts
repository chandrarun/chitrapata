/** Asia/Kolkata calendar helpers for daily release & theatre intelligence. */

export const THEATRE_TIMEZONE = 'Asia/Kolkata';

/** Calendar date YYYY-MM-DD in Asia/Kolkata. */
export function istDateString(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: THEATRE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Start of IST calendar day as a UTC Date (midnight IST). */
export function istDayStart(dateStr?: string): Date {
  const d = dateStr ?? istDateString();
  return new Date(`${d}T00:00:00+05:30`);
}

export function istDayEnd(dateStr?: string): Date {
  const d = dateStr ?? istDateString();
  return new Date(`${d}T23:59:59.999+05:30`);
}

/** Current hour (0–23) in Asia/Kolkata. */
export function istHour(now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: THEATRE_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  }).formatToParts(now);
  return Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
}

export function istMinute(now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: THEATRE_TIMEZONE,
    minute: '2-digit',
  }).formatToParts(now);
  return Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
}

export function daysAgoIst(days: number, from = new Date()): Date {
  const start = istDayStart(istDateString(from));
  start.setTime(start.getTime() - days * 24 * 60 * 60 * 1000);
  return start;
}

export function addDaysIst(dateStr: string, days: number): string {
  const d = istDayStart(dateStr);
  d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
  return istDateString(d);
}

/** Parse "HH:MM" or "H:MM AM/PM" against showDate; return Date in IST. */
export function showDateTimeIst(showDate: Date | string, showTime: string): Date {
  const dateStr =
    typeof showDate === 'string'
      ? showDate.slice(0, 10)
      : istDateString(showDate);
  const cleaned = showTime.trim().toUpperCase();
  let hour = 0;
  let minute = 0;
  const ampm = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  const h24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (ampm) {
    hour = Number(ampm[1]) % 12;
    if (ampm[3] === 'PM') hour += 12;
    minute = Number(ampm[2]);
  } else if (h24) {
    hour = Number(h24[1]);
    minute = Number(h24[2]);
  }
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:${mm}:00+05:30`);
}

export type DailyScheduleConfig = {
  discoveryHourIst: number;
  verificationHourIst: number;
  theatreHourIst: number;
  reconciliationHourIst: number;
  recentReleaseDays: number;
  noLongerRunningConfirmations: number;
};

export const DEFAULT_DAILY_SCHEDULE: DailyScheduleConfig = {
  discoveryHourIst: 6,
  verificationHourIst: 10,
  theatreHourIst: 18,
  reconciliationHourIst: 22,
  recentReleaseDays: 7,
  noLongerRunningConfirmations: 3,
};

export function parseDailyScheduleFromEnv(): DailyScheduleConfig {
  return {
    discoveryHourIst: Number(process.env.DAILY_DISCOVERY_HOUR_IST ?? DEFAULT_DAILY_SCHEDULE.discoveryHourIst),
    verificationHourIst: Number(
      process.env.DAILY_VERIFICATION_HOUR_IST ?? DEFAULT_DAILY_SCHEDULE.verificationHourIst,
    ),
    theatreHourIst: Number(process.env.DAILY_THEATRE_HOUR_IST ?? DEFAULT_DAILY_SCHEDULE.theatreHourIst),
    reconciliationHourIst: Number(
      process.env.DAILY_RECONCILIATION_HOUR_IST ?? DEFAULT_DAILY_SCHEDULE.reconciliationHourIst,
    ),
    recentReleaseDays: Number(
      process.env.DAILY_RECENT_RELEASE_DAYS ?? DEFAULT_DAILY_SCHEDULE.recentReleaseDays,
    ),
    noLongerRunningConfirmations: Number(
      process.env.DAILY_NO_LONGER_RUNNING_CONFIRMATIONS ??
        DEFAULT_DAILY_SCHEDULE.noLongerRunningConfirmations,
    ),
  };
}
