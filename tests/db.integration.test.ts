/**
 * Saving logic against a real MongoDB.
 *
 * Uses MONGO_URI_TEST when set (for example on the closed network), otherwise starts
 * an in-memory MongoDB with mongodb-memory-server, which needs to download MongoDB
 * the first time. With neither available, these tests are skipped, not failed.
 */
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { AnswerModel, AttemptModel, ensureIndexes } from "../src/models";
import { AnswerSchema } from "../src/schemas/answer.schema";
import { AttemptSchema } from "../src/schemas/attempt.schema";
import { UserSchema } from "../src/schemas/user.schema";
import { saveAnswers } from "../src/services/answers.service";
import { saveAttempts } from "../src/services/attempts.service";
import { saveUsers } from "../src/services/users.service";

let stopMemoryServer: (() => Promise<unknown>) | undefined;
let available = false;

async function findMongo(): Promise<string | undefined> {
  if (process.env.MONGO_URI_TEST) return process.env.MONGO_URI_TEST;
  try {
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    const server = await MongoMemoryServer.create();
    stopMemoryServer = () => server.stop();
    return server.getUri();
  } catch (error) {
    console.warn(
      `Database tests skipped: no MongoDB available (${error instanceof Error ? error.message : error}). ` +
        "Set MONGO_URI_TEST to run them.",
    );
    return undefined;
  }
}

beforeAll(async () => {
  const uri = await findMongo();
  if (!uri) return;
  await mongoose.connect(uri, { dbName: `lomdot_test_${process.pid}_${Date.now()}`, serverSelectionTimeoutMS: 10_000 });
  await ensureIndexes();
  available = true;
});

afterAll(async () => {
  if (available) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
  await stopMemoryServer?.();
});

beforeEach((context) => {
  if (!available) context.skip();
});

afterEach(async () => {
  if (!available) return;
  // Empty every collection so each test starts clean.
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
});

const attempt = (overrides: Record<string, unknown> = {}) =>
  AttemptSchema.parse({
    userId: "1234",
    lomdaId: "57",
    attempt: 1,
    startedAt: "2026-12-10T08:00:00Z",
    lastActivityAt: "2026-12-10T08:10:00Z",
    totalTimeSec: 600,
    status: "incomplete",
    ...overrides,
  });

const user = (overrides: Record<string, unknown> = {}) =>
  UserSchema.parse({ userId: "1234", unit: "יחידה א", section: "מדור 1", course: "קורס 10", branch: "ענף ב", ...overrides });

describe("attempts", () => {
  it("updates the same attempt when it is sent again, never duplicates it", async () => {
    await saveAttempts([attempt()]);
    const result = await saveAttempts([attempt()]);
    expect(result).toEqual({ saved: 1, ignoredStale: 0 });
    expect(await AttemptModel.countDocuments()).toBe(1);
  });

  it("applies a newer update and skips an older one that arrives late", async () => {
    await saveAttempts([attempt()]);
    await saveAttempts([
      attempt({ lastActivityAt: "2026-12-10T08:30:00Z", totalTimeSec: 1800, status: "passed", score: 90 }),
    ]);
    const late = await saveAttempts([attempt({ lastActivityAt: "2026-12-10T08:20:00Z", totalTimeSec: 1200 })]);

    expect(late).toEqual({ saved: 0, ignoredStale: 1 });
    const stored = await AttemptModel.findOne().lean();
    expect(stored).toMatchObject({ totalTimeSec: 1800, status: "passed", score: 90, isFinished: true, isGraded: true });
  });

  it("stores a missing grade as null and marks the attempt ungraded", async () => {
    await saveAttempts([attempt({ status: "completed" })]);
    const stored = await AttemptModel.findOne().lean();
    expect(stored).toMatchObject({ score: null, isGraded: false, isFinished: true });
  });

  it("keeps each attempt of a learner as its own entry", async () => {
    await saveAttempts([attempt({ status: "failed", score: 55 }), attempt({ attempt: 2, status: "passed", score: 82 })]);
    const stored = await AttemptModel.find().sort({ attempt: 1 }).lean();
    expect(stored.map((a) => [a.attempt, a.score])).toEqual([
      [1, 55],
      [2, 82],
    ]);
  });
});

describe("hierarchy snapshot", () => {
  it("copies the learner's hierarchy into a new attempt", async () => {
    await saveUsers([user()]);
    await saveAttempts([attempt()]);
    const stored = await AttemptModel.findOne().lean();
    expect(stored).toMatchObject({ unit: "יחידה א", section: "מדור 1", course: "קורס 10", branch: "ענף ב" });
    expect(stored?.hierarchyCapturedAt).toBeInstanceOf(Date);
  });

  it("does not rewrite old attempts when the learner moves", async () => {
    await saveUsers([user()]);
    await saveAttempts([attempt()]);
    await saveUsers([user({ unit: "יחידה ב" })]);
    await saveAttempts([attempt({ attempt: 2 })]);

    const stored = await AttemptModel.find().sort({ attempt: 1 }).lean();
    expect(stored.map((a) => a.unit)).toEqual(["יחידה א", "יחידה ב"]);
  });

  it("fills in attempts that arrived before their learner", async () => {
    await saveAttempts([attempt(), attempt({ attempt: 2 })]);
    expect((await AttemptModel.findOne().lean())?.unit).toBeNull();

    const result = await saveUsers([user()]);
    expect(result.attemptsBackfilled).toBe(2);
    const stored = await AttemptModel.find().lean();
    expect(stored.every((a) => a.unit === "יחידה א")).toBe(true);
  });
});

describe("answers", () => {
  it("saves each answer once and marks it correct or wrong", async () => {
    const answers = [
      AnswerSchema.parse({ userId: "1234", lomdaId: "57", attempt: 1, index: 0, questionId: "q01", result: "wrong" }),
      AnswerSchema.parse({ userId: "1234", lomdaId: "57", attempt: 1, index: 1, questionId: "q01", result: "correct" }),
    ];
    await saveAnswers(answers);
    await saveAnswers(answers);

    const stored = await AnswerModel.find().sort({ index: 1 }).lean();
    expect(stored.map((a) => [a.questionId, a.isCorrect])).toEqual([
      ["q01", false],
      ["q01", true],
    ]);
  });
});

describe("end to end over HTTP", () => {
  const KEY = "test-key-0123456789abcdef";
  const app = createApp({ apiKeys: [KEY], maxBatchSize: 100, bodyLimit: "1mb" });

  it("saves records sent the way Moodle sends them", async () => {
    const res = await request(app)
      .post("/api/v1/attempts")
      .set("x-api-key", KEY)
      .send({
        items: [
          {
            userId: 1234,
            lomdaId: 57,
            attempt: "1",
            startedAt: 1765353600,
            lastActivityAt: 1765354200,
            totalTimeSec: "0000:10:00.00",
            status: "incomplete",
            score: "",
            lastLocation: "p02-safety",
          },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: 1, saved: 1, ignoredStale: 0 });

    const stored = await AttemptModel.findOne().lean();
    expect(stored).toMatchObject({ userId: "1234", lomdaId: "57", totalTimeSec: 600, score: null, lastLocation: "p02-safety" });

    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
  });
});
