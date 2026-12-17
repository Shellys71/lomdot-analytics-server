import { describe, expect, it } from "vitest";
import { AnswerSchema } from "../src/schemas/answer.schema";
import { AttemptSchema } from "../src/schemas/attempt.schema";
import { LomdaSchema } from "../src/schemas/lomda.schema";
import { UserSchema } from "../src/schemas/user.schema";
import { parseScormTimespan, toDate } from "../src/utils/time";

const attempt = {
  userId: "1234",
  lomdaId: 57,
  attempt: 1,
  startedAt: "2026-12-10T08:00:00Z",
  lastActivityAt: 1765360800, // Unix seconds, as Moodle stores times
  totalTimeSec: "0000:25:30.50",
  status: "Completed ",
  score: "85",
  lastLocation: "p05-quiz",
};

describe("time helpers", () => {
  it("parses SCORM timespans", () => {
    expect(parseScormTimespan("0000:25:30.50")).toBe(1530.5);
    expect(parseScormTimespan("01:00:00")).toBe(3600);
    expect(parseScormTimespan("0002:00:00.5")).toBe(7200.5);
    expect(parseScormTimespan("25:30")).toBeNull();
    expect(parseScormTimespan("0000:61:00")).toBeNull();
  });

  it("reads Unix seconds, milliseconds and ISO text", () => {
    const expected = new Date("2025-12-10T10:00:00Z").getTime();
    expect(toDate(1765360800).getTime()).toBe(expected);
    expect(toDate(1765360800000).getTime()).toBe(expected);
    expect(toDate("1765360800").getTime()).toBe(expected);
    expect(toDate("2025-12-10T10:00:00Z").getTime()).toBe(expected);
  });
});

describe("AttemptSchema", () => {
  it("cleans a typical Moodle attempt", () => {
    const result = AttemptSchema.parse(attempt);
    expect(result).toEqual({
      userId: "1234",
      lomdaId: "57",
      attempt: 1,
      startedAt: new Date("2026-12-10T08:00:00Z"),
      lastActivityAt: new Date("2025-12-10T10:00:00Z"),
      totalTimeSec: 1530.5,
      status: "completed",
      score: 85,
      lastLocation: "p05-quiz",
    });
  });

  it("keeps an empty grade empty, and a real 0 as 0", () => {
    expect(AttemptSchema.parse({ ...attempt, score: "" }).score).toBeNull();
    expect(AttemptSchema.parse({ ...attempt, score: undefined }).score).toBeNull();
    expect(AttemptSchema.parse({ ...attempt, score: 0 }).score).toBe(0);
  });

  it("turns missing optional fields into null", () => {
    const { startedAt, totalTimeSec, score, lastLocation, ...required } = attempt;
    const result = AttemptSchema.parse(required);
    expect(result.startedAt).toBeNull();
    expect(result.totalTimeSec).toBeNull();
    expect(result.score).toBeNull();
    expect(result.lastLocation).toBeNull();
  });

  it("accepts duration in seconds", () => {
    expect(AttemptSchema.parse({ ...attempt, totalTimeSec: 90 }).totalTimeSec).toBe(90);
    expect(AttemptSchema.parse({ ...attempt, totalTimeSec: "90" }).totalTimeSec).toBe(90);
  });

  it.each([
    ["grade above 100", { score: 120 }, "score"],
    ["grade that is not a number", { score: "abc" }, "score"],
    ["unknown status", { status: "done" }, "status"],
    ["missing lastActivityAt", { lastActivityAt: undefined }, "lastActivityAt"],
    ["date in milliseconds-as-seconds territory", { lastActivityAt: "1970-01-02" }, "lastActivityAt"],
    ["attempt 0", { attempt: 0 }, "attempt"],
    ["bad duration", { totalTimeSec: "25 minutes" }, "totalTimeSec"],
    ["empty userId", { userId: " " }, "userId"],
  ])("rejects %s", (_name, change, field) => {
    const result = AttemptSchema.safeParse({ ...attempt, ...change });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toContain(field);
  });
});

describe("AnswerSchema", () => {
  it("accepts an answered question", () => {
    const result = AnswerSchema.parse({
      userId: "1234",
      lomdaId: "57",
      attempt: "2",
      index: "0",
      questionId: "q01",
      type: "choice",
      response: "b",
      result: "wrong",
      answeredAt: 1765360800,
    });
    expect(result).toMatchObject({ attempt: 2, index: 0, type: "choice", result: "wrong" });
  });

  it("rejects an unknown question type", () => {
    const result = AnswerSchema.safeParse({ userId: "1", lomdaId: "2", attempt: 1, index: 0, questionId: "q01", type: "essay" });
    expect(result.success).toBe(false);
  });
});

describe("LomdaSchema", () => {
  it("requires a lomda name and a Moodle course", () => {
    expect(LomdaSchema.safeParse({ lomdaId: "57" }).success).toBe(false);
    const result = LomdaSchema.parse({ lomdaId: 57, lomdaName: "עזרה ראשונה", moodleCourseId: 12, revision: "3" });
    expect(result).toMatchObject({ lomdaId: "57", moodleCourseId: "12", revision: 3, uploadedAt: null, packageName: null });
  });
});

describe("UserSchema", () => {
  it("keeps only the ID and the hierarchy", () => {
    const result = UserSchema.parse({
      userId: "1234",
      unit: "יחידה א",
      section: "מדור ב",
      course: "",
      branch: "ענף ג",
      firstName: "Noa",
      email: "noa@example.com",
    });
    expect(result).toEqual({ userId: "1234", unit: "יחידה א", section: "מדור ב", course: null, branch: "ענף ג" });
  });
});
