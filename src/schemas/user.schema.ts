import { z } from "zod";
import { id, optionalText } from "./common";

/**
 * A learner and their place in the hierarchy, sent by the main app.
 * Only the ID and the hierarchy are kept: any other field (names, emails) is dropped.
 */
export const UserSchema = z.object({
  /** Same value as cmi.core.student_id in Moodle. */
  userId: id,
  /** יחידה */
  unit: optionalText(255),
  /** מדור */
  section: optionalText(255),
  /** קורס */
  course: optionalText(255),
  /** ענף */
  branch: optionalText(255),
});

export type UserInput = z.output<typeof UserSchema>;
