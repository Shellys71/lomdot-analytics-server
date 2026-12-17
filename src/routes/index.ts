import { Router } from "express";
import { AnswerSchema } from "../schemas/answer.schema";
import { AttemptSchema } from "../schemas/attempt.schema";
import { LomdaSchema } from "../schemas/lomda.schema";
import { UserSchema } from "../schemas/user.schema";
import { saveAnswers } from "../services/answers.service";
import { saveAttempts } from "../services/attempts.service";
import { saveLomdot } from "../services/lomdot.service";
import { saveUsers } from "../services/users.service";
import { ingest } from "./ingest";

/** The ingest endpoints, mounted under /api/v1. */
export function createIngestRouter(maxBatchSize: number): Router {
  const router = Router();
  router.post("/attempts", ingest("attempts", AttemptSchema, saveAttempts, maxBatchSize));
  router.post("/answers", ingest("answers", AnswerSchema, saveAnswers, maxBatchSize));
  router.post("/lomdot", ingest("lomdot", LomdaSchema, saveLomdot, maxBatchSize));
  router.post("/users", ingest("users", UserSchema, saveUsers, maxBatchSize));
  return router;
}
