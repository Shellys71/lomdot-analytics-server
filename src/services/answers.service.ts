import { AnswerModel } from "../models";
import type { AnswerInput } from "../schemas/answer.schema";
import { tally, upsertOne, type SaveResult } from "./upsert";

function isCorrect(result: string | null): boolean | null {
  if (result === null) return null;
  const value = result.toLowerCase();
  if (value === "correct") return true;
  if (value === "wrong" || value === "incorrect") return false;
  return null;
}

/** Saves answers. Key: userId + lomdaId + attempt + index, so a resend updates the same row. */
export async function saveAnswers(items: AnswerInput[]): Promise<SaveResult> {
  const outcomes: Array<"saved" | "stale"> = [];
  for (const item of items) {
    const now = new Date();
    const filter = { userId: item.userId, lomdaId: item.lomdaId, attempt: item.attempt, index: item.index };
    const set = {
      questionId: item.questionId,
      type: item.type,
      response: item.response,
      result: item.result,
      isCorrect: isCorrect(item.result),
      answeredAt: item.answeredAt,
      receivedAt: now,
    };
    outcomes.push(await upsertOne(AnswerModel, filter, set, { firstReceivedAt: now }));
  }
  return tally(outcomes);
}
