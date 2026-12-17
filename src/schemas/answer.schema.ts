import { z } from "zod";
import { id, nonNegativeInt, optionalDate, optionalText, positiveInt } from "./common";

export const INTERACTION_TYPES = [
  "true-false",
  "choice",
  "fill-in",
  "matching",
  "performance",
  "sequencing",
  "likert",
  "numeric",
] as const;

/** One answered question (cmi.interactions.n). A second try at the same question is a new row. */
export const AnswerSchema = z.object({
  userId: id,
  lomdaId: id,
  attempt: positiveInt,
  /** The n in cmi.interactions.n: order of answers within the attempt. */
  index: nonNegativeInt,
  questionId: id,
  type: z.preprocess(
    (value) => (value === undefined || value === "" ? null : typeof value === "string" ? value.trim() : value),
    z.enum(INTERACTION_TYPES, { error: `Expected one of: ${INTERACTION_TYPES.join(", ")}` }).nullable(),
  ),
  /** What the learner answered. */
  response: optionalText(4096),
  /** "correct", "wrong", "unanticipated", "neutral", or a number as text. */
  result: optionalText(64),
  /** Moodle's save time (the package itself records time of day only). */
  answeredAt: optionalDate,
});

export type AnswerInput = z.output<typeof AnswerSchema>;
