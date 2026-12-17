import { z } from "zod";
import { id, optionalDate, optionalNonNegativeInt, optionalText } from "./common";

/** Details of one lomda (one Moodle SCORM activity). */
export const LomdaSchema = z.object({
  /** Moodle activity ID (course module). */
  lomdaId: id,
  /** Activity name in Moodle (שם התוצר). */
  lomdaName: z.string({ error: "lomdaName is required" }).trim().min(1).max(500),
  /** "name" from the lomda's package.json: groups one product uploaded to several courses. */
  packageName: optionalText(255),
  /** Package update counter, if Moodle has one. */
  revision: optionalNonNegativeInt,
  moodleCourseId: id,
  moodleCourseName: optionalText(500),
  /** תאריך העלאה */
  uploadedAt: optionalDate,
  /** תאריך הטמעה */
  deployedAt: optionalDate,
});

export type LomdaInput = z.output<typeof LomdaSchema>;
