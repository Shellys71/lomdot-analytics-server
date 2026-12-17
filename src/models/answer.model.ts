import { Schema, model, type InferSchemaType } from "mongoose";

/** answers: one document per answered question (cmi.interactions.n). */
const answerSchema = new Schema(
  {
    userId: { type: String, required: true },
    lomdaId: { type: String, required: true },
    attempt: { type: Number, required: true },
    index: { type: Number, required: true },
    questionId: { type: String, required: true },
    type: { type: String, default: null },
    response: { type: String, default: null },
    result: { type: String, default: null },
    /** true for "correct", false for "wrong", null for anything else. */
    isCorrect: { type: Boolean, default: null },
    answeredAt: { type: Date, default: null },
    firstReceivedAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true },
  },
  { collection: "answers", versionKey: false },
);

answerSchema.index({ userId: 1, lomdaId: 1, attempt: 1, index: 1 }, { unique: true });
answerSchema.index({ lomdaId: 1, questionId: 1 });

export type AnswerDoc = InferSchemaType<typeof answerSchema>;
export const AnswerModel = model("Answer", answerSchema);
