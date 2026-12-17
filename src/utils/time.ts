/** SCORM 1.2 timespan: "HHHH:MM:SS.SS" (hours may have 2–4 digits, centiseconds are optional). */
const SCORM_TIMESPAN = /^(\d{2,4}):([0-5]\d):([0-5]\d)(?:\.(\d{1,2}))?$/;

/** "0001:30:05.50" → 5405.5 seconds. Null when the text is not a SCORM timespan. */
export function parseScormTimespan(value: string): number | null {
  const match = SCORM_TIMESPAN.exec(value.trim());
  if (!match) return null;
  const [, hours, minutes, seconds, fraction = "0"] = match;
  const centiseconds = Number(fraction.padEnd(2, "0"));
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds) + centiseconds / 100;
}

/**
 * Moodle stores times as Unix timestamps in seconds; other senders may use milliseconds
 * or ISO text. Numbers below 1e11 are read as seconds (1e11 seconds is the year 5138).
 */
export function toDate(value: number | string): Date {
  if (typeof value === "number") return new Date(value < 1e11 ? value * 1000 : value);
  const text = value.trim();
  if (/^\d+$/.test(text)) return toDate(Number(text));
  return new Date(text);
}
