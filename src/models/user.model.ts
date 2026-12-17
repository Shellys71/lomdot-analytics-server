import { Schema, model, type InferSchemaType } from "mongoose";

/** users: each learner's current place in the hierarchy. */
const userSchema = new Schema(
  {
    userId: { type: String, required: true },
    unit: { type: String, default: null },
    section: { type: String, default: null },
    course: { type: String, default: null },
    branch: { type: String, default: null },
    firstReceivedAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true },
  },
  { collection: "users", versionKey: false },
);

userSchema.index({ userId: 1 }, { unique: true });

export type UserDoc = InferSchemaType<typeof userSchema>;
export const UserModel = model("User", userSchema);
