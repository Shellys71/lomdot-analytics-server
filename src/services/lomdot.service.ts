import { LomdaModel } from "../models";
import type { LomdaInput } from "../schemas/lomda.schema";
import { tally, upsertOne, type SaveResult } from "./upsert";

/** Saves lomda details. Key: lomdaId. The latest version sent wins. */
export async function saveLomdot(items: LomdaInput[]): Promise<SaveResult> {
  const outcomes: Array<"saved" | "stale"> = [];
  for (const { lomdaId, ...details } of items) {
    const now = new Date();
    outcomes.push(await upsertOne(LomdaModel, { lomdaId }, { ...details, receivedAt: now }, { firstReceivedAt: now }));
  }
  return tally(outcomes);
}
