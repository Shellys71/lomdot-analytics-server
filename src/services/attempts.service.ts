import { AttemptModel, UserModel } from "../models";
import { FINISHED_STATUSES } from "../schemas/common";
import type { AttemptInput } from "../schemas/attempt.schema";
import { hierarchyOf } from "./hierarchy";
import { tally, upsertOne, type SaveResult } from "./upsert";

/**
 * Saves attempts. Moodle sends an attempt again each time it changes, so:
 * - the same attempt is updated, never duplicated (key: userId + lomdaId + attempt)
 * - an update older than what is stored (by lastActivityAt) is skipped
 * - a new attempt gets the learner's current hierarchy, if the learner is known.
 *   Otherwise it is filled in when the main app sends that learner (see users.service).
 */
export async function saveAttempts(items: AttemptInput[]): Promise<SaveResult> {
  const userIds = [...new Set(items.map((item) => item.userId))];
  const users = await UserModel.find({ userId: { $in: userIds } }).lean();
  const usersById = new Map(users.map((user) => [user.userId, user]));

  const outcomes: Array<"saved" | "stale"> = [];
  for (const item of items) {
    const now = new Date();
    const user = usersById.get(item.userId);

    const filter = {
      userId: item.userId,
      lomdaId: item.lomdaId,
      attempt: item.attempt,
      // Matches only when the stored data is not newer than this update.
      lastActivityAt: { $lte: item.lastActivityAt },
    };
    const set = {
      startedAt: item.startedAt,
      lastActivityAt: item.lastActivityAt,
      totalTimeSec: item.totalTimeSec,
      status: item.status,
      score: item.score,
      lastLocation: item.lastLocation,
      isFinished: FINISHED_STATUSES.has(item.status),
      isGraded: item.score !== null,
      receivedAt: now,
    };
    const setOnInsert = {
      firstReceivedAt: now,
      ...(user ? { ...hierarchyOf(user), hierarchyCapturedAt: now } : {}),
    };

    outcomes.push(await upsertOne(AttemptModel, filter, set, setOnInsert));
  }
  return tally(outcomes);
}
