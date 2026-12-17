import { AnswerModel } from "./answer.model";
import { AttemptModel } from "./attempt.model";
import { LomdaModel } from "./lomda.model";
import { UserModel } from "./user.model";

export { AnswerModel, AttemptModel, LomdaModel, UserModel };

/**
 * Creates the indexes before the server accepts data. The unique indexes are what
 * stop duplicates and late, older updates, so they must exist before the first write.
 */
export async function ensureIndexes(): Promise<void> {
  await Promise.all([AttemptModel, AnswerModel, LomdaModel, UserModel].map((m) => m.createIndexes()));
}
