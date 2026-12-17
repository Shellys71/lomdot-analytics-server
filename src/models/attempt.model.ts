import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * attempts: one document per learner, lomda and attempt (= one entry).
 * Flat on purpose: each row carries the learner's hierarchy as it was when the
 * attempt was first saved, so Tableau needs no joins and history is not rewritten
 * when a learner moves to another unit.
 */
const attemptSchema = new Schema(
  {
    userId: { type: String, required: true },
    lomdaId: { type: String, required: true },
    attempt: { type: Number, required: true },
    startedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, required: true },
    totalTimeSec: { type: Number, default: null },
    status: { type: String, required: true },
    score: { type: Number, default: null },
    lastLocation: { type: String, default: null },

    // Calculated on save, for simpler Tableau filters.
    isFinished: { type: Boolean, required: true },
    isGraded: { type: Boolean, required: true },

    // Hierarchy snapshot, copied from the users collection.
    unit: { type: String, default: null },
    section: { type: String, default: null },
    course: { type: String, default: null },
    branch: { type: String, default: null },
    /** When the snapshot was taken. Null until the learner's hierarchy is known. */
    hierarchyCapturedAt: { type: Date, default: null },

    firstReceivedAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true },
  },
  { collection: "attempts", versionKey: false },
);

attemptSchema.index({ userId: 1, lomdaId: 1, attempt: 1 }, { unique: true });
attemptSchema.index({ lomdaId: 1, startedAt: 1 });
attemptSchema.index({ userId: 1, hierarchyCapturedAt: 1 });

export type AttemptDoc = InferSchemaType<typeof attemptSchema>;
export const AttemptModel = model("Attempt", attemptSchema);
