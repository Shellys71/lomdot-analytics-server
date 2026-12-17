/**
 * Field types shared by the record schemas.
 *
 * Moodle sends SCORM values as text ("85", "0001:30:05.50") and times as Unix
 * timestamps, so each type accepts the forms a sender is likely to use and turns
 * them into one clean value. Missing and empty values become null.
 */
import { z } from "zod";
import { parseScormTimespan, toDate } from "../utils/time";

const isBlank = (value: unknown): boolean =>
  value === undefined || value === null || (typeof value === "string" && value.trim() === "");

/** Earliest and latest dates accepted. Catches seconds and milliseconds being mixed up. */
const MIN_DATE = new Date("2000-01-01T00:00:00Z");
const MAX_DATE = new Date("2100-01-01T00:00:00Z");

/** An ID from Moodle or the main app. Numbers are accepted and stored as text. */
export const id = z
  .union([z.string(), z.number()], { error: "Expected an ID (text or number)" })
  .transform((value) => String(value).trim())
  .pipe(z.string().min(1, "ID must not be empty").max(255));

/** Optional text. Empty becomes null. */
export const optionalText = (maxLength: number) =>
  z.preprocess(
    (value) => (isBlank(value) ? null : typeof value === "number" ? String(value) : value),
    z.string().trim().max(maxLength).nullable(),
  );

/** Whole number of 1 or more, given as a number or as text. */
export const positiveInt = z.coerce.number({ error: "Expected a whole number" }).int().min(1);

/** Whole number of 0 or more, given as a number or as text. */
export const nonNegativeInt = z.coerce.number({ error: "Expected a whole number" }).int().min(0);

/** Optional whole number of 0 or more. Empty becomes null. */
export const optionalNonNegativeInt = z.preprocess(
  (value) => (isBlank(value) ? null : typeof value === "string" ? Number(value) : value),
  z.number({ error: "Expected a whole number" }).int().min(0).nullable(),
);

const dateValue = z
  .date({ error: "Expected an ISO date-time or a Unix timestamp" })
  .min(MIN_DATE, "Date is before 2000: check seconds vs milliseconds")
  .max(MAX_DATE, "Date is after 2100: check seconds vs milliseconds");

const toDateOrPassThrough = (value: unknown): unknown =>
  typeof value === "number" || typeof value === "string" ? toDate(value) : value;

/** Required date-time: ISO text, or a Unix timestamp in seconds or milliseconds. */
export const requiredDate = z.preprocess(
  (value) => (isBlank(value) ? undefined : toDateOrPassThrough(value)),
  dateValue,
);

/** Optional date-time. Empty becomes null. */
export const optionalDate = z.preprocess(
  (value) => (isBlank(value) ? null : toDateOrPassThrough(value)),
  dateValue.nullable(),
);

/** Duration in seconds, given as seconds or as a SCORM timespan "HHHH:MM:SS.SS". Empty becomes null. */
export const durationSec = z.preprocess(
  (value) => {
    if (isBlank(value)) return null;
    if (typeof value !== "string") return value;
    const text = value.trim();
    if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
    return parseScormTimespan(text) ?? value;
  },
  z.number({ error: "Expected seconds, or a SCORM timespan HHHH:MM:SS.SS" }).min(0).nullable(),
);

/**
 * Grade 0–100. Empty means the lomda is not graded and becomes null.
 * A real 0 stays 0: it is a grade, not a missing value.
 */
export const score = z.preprocess(
  (value) => (isBlank(value) ? null : typeof value === "string" ? Number(value) : value),
  z.number({ error: "Expected a grade between 0 and 100" }).min(0).max(100).nullable(),
);

export const LESSON_STATUSES = ["passed", "completed", "failed", "incomplete", "browsed", "not attempted"] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

/** SCORM 1.2 lesson status, case and spaces ignored. */
export const lessonStatus = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.enum(LESSON_STATUSES, { error: `Expected one of: ${LESSON_STATUSES.join(", ")}` }),
);

/** Statuses that end an attempt: the next visit starts a new entry. */
export const FINISHED_STATUSES: ReadonlySet<LessonStatus> = new Set(["completed", "passed", "failed"]);
