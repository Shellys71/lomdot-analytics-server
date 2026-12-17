import { Schema, model, type InferSchemaType } from "mongoose";

/** lomdot: one document per lomda (Moodle SCORM activity). */
const lomdaSchema = new Schema(
  {
    lomdaId: { type: String, required: true },
    lomdaName: { type: String, required: true },
    packageName: { type: String, default: null },
    revision: { type: Number, default: null },
    moodleCourseId: { type: String, required: true },
    moodleCourseName: { type: String, default: null },
    uploadedAt: { type: Date, default: null },
    deployedAt: { type: Date, default: null },
    firstReceivedAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true },
  },
  { collection: "lomdot", versionKey: false },
);

lomdaSchema.index({ lomdaId: 1 }, { unique: true });
lomdaSchema.index({ packageName: 1 });

export type LomdaDoc = InferSchemaType<typeof lomdaSchema>;
export const LomdaModel = model("Lomda", lomdaSchema);
