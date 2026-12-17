import { z } from "zod";
import { durationSec, id, lessonStatus, optionalDate, optionalText, positiveInt, requiredDate, score } from "./common";

/** One learner's attempt (= one entry, כניסה) at one lomda. Sent by Moodle whenever it changes. */
export const AttemptSchema = z.object({
  userId: id,
  /** Moodle activity ID (course module). */
  lomdaId: id,
  attempt: positiveInt,
  /** First launch of the attempt (זמן כניסה). */
  startedAt: optionalDate,
  /** Last time Moodle saved data in the attempt (זמן יציאה). Newer values win. */
  lastActivityAt: requiredDate,
  /** cmi.core.total_time: all visits of the attempt added up (משך זמן שימוש). */
  totalTimeSec: durationSec,
  status: lessonStatus,
  /** cmi.core.score.raw. Null for ungraded lomdot. */
  score,
  /** cmi.core.lesson_location: where the learner stopped. */
  lastLocation: optionalText(255),
});

export type AttemptInput = z.output<typeof AttemptSchema>;
