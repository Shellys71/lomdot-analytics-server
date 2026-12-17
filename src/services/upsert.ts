import type { Model } from "mongoose";

export interface SaveResult {
  /** Records written (new, or updates to existing ones). */
  saved: number;
  /** Records skipped because newer data was already stored. */
  ignoredStale: number;
}

export function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}

/**
 * Update-or-insert one record by its key.
 *
 * `filter` holds the record's key, and may add a condition (such as "stored data is
 * not newer"). When the key exists but the condition fails, the insert hits the
 * unique index and MongoDB reports a duplicate key. That means either the stored
 * record is newer (a stale update, skipped), or another request inserted the same
 * record a moment earlier. One plain update tells the two apart.
 */
export async function upsertOne(
  // Each collection has its own document type; this helper only passes values through.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>,
  filter: Record<string, unknown>,
  set: Record<string, unknown>,
  setOnInsert: Record<string, unknown>,
): Promise<"saved" | "stale"> {
  try {
    await model.updateOne(filter, { $set: set, $setOnInsert: setOnInsert }, { upsert: true });
    return "saved";
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const result = await model.updateOne(filter, { $set: set });
    return result.matchedCount > 0 ? "saved" : "stale";
  }
}

export function tally(outcomes: Array<"saved" | "stale">): SaveResult {
  return {
    saved: outcomes.filter((o) => o === "saved").length,
    ignoredStale: outcomes.filter((o) => o === "stale").length,
  };
}
