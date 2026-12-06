import { formatTime } from "../types";

export function parseTimeOfDay(value: string): Date | null {
  const normalized = value.trim().toLowerCase();
  const match = normalized.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const seconds = parseInt(match[3] || "0", 10);
  const period = match[4];

  if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) return null;
  if (hours === 12 && period === "am") hours = 0;
  if (period === "pm" && hours !== 12) hours += 12;

  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    seconds,
  );

  return target;
}

export function calculateDurationFromReturnTime(returnTime: string): number {
  const target = parseTimeOfDay(returnTime);
  if (!target) return 0;

  const now = new Date();
  let diff = (target.getTime() - now.getTime()) / 1000;
  if (diff < 0) {
    // If the target time has already passed today, assume tomorrow
    diff += 24 * 3600;
  }
  return Math.max(0, Math.floor(diff));
}

export function formatReturnTime(durationSeconds: number): string {
  const target = new Date(Date.now() + durationSeconds * 1000);
  return target.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function replacePlaceholders(
  text: string,
  remainingSeconds: number,
  date = new Date(),
): string {
  const timeString = formatTime(remainingSeconds);
  const dateString = date.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeOfDay = date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });

  return text
    .replace(/\{time\}/g, timeString)
    .replace(/\{remaining\}/g, timeString)
    .replace(/\{date\}/g, dateString)
    .replace(/\{clock\}/g, timeOfDay)
    .replace(/\{return\}/g, formatReturnTime(remainingSeconds));
}

export function secondsToTimeInput(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function calculateReturnTime(durationSeconds: number): string {
  const now = new Date();
  const target = new Date(now.getTime() + durationSeconds * 1000);
  return target.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}
