import { AttemptModel, UserModel } from "../models";
import type { UserInput } from "../schemas/user.schema";
import { hierarchyOf } from "./hierarchy";
import { tally, upsertOne, type SaveResult } from "./upsert";

export interface UsersSaveResult extends SaveResult {
  /** Attempts that arrived before their learner was known and now got a hierarchy. */
  attemptsBackfilled: number;
}

/**
 * Saves learners' current hierarchy. Key: userId. The latest version sent wins.
 * Attempts already saved keep the hierarchy they were saved with; only attempts
 * that have none yet are filled in.
 */
export async function saveUsers(items: UserInput[]): Promise<UsersSaveResult> {
  const outcomes: Array<"saved" | "stale"> = [];
  let attemptsBackfilled = 0;

  for (const { userId, ...rest } of items) {
    const now = new Date();
    const hierarchy = hierarchyOf(rest);
    outcomes.push(await upsertOne(UserModel, { userId }, { ...hierarchy, receivedAt: now }, { firstReceivedAt: now }));

    const backfill = await AttemptModel.updateMany(
      { userId, hierarchyCapturedAt: null },
      { $set: { ...hierarchy, hierarchyCapturedAt: now } },
    );
    attemptsBackfilled += backfill.modifiedCount;
  }

  return { ...tally(outcomes), attemptsBackfilled };
}
