/**
 * HTTP layer: authentication, body formats, validation and responses.
 * The save functions are replaced with stand-ins, so no database is needed here;
 * tests/db.integration.test.ts covers the saving itself.
 */
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/services/attempts.service", () => ({
  saveAttempts: vi.fn(async (items: unknown[]) => ({ saved: items.length, ignoredStale: 0 })),
}));
vi.mock("../src/services/answers.service", () => ({
  saveAnswers: vi.fn(async (items: unknown[]) => ({ saved: items.length, ignoredStale: 0 })),
}));
vi.mock("../src/services/lomdot.service", () => ({
  saveLomdot: vi.fn(async (items: unknown[]) => ({ saved: items.length, ignoredStale: 0 })),
}));
vi.mock("../src/services/users.service", () => ({
  saveUsers: vi.fn(async (items: unknown[]) => ({ saved: items.length, ignoredStale: 0, attemptsBackfilled: 0 })),
}));

import { createApp } from "../src/app";
import { saveAttempts } from "../src/services/attempts.service";

const KEY = "test-key-0123456789abcdef";
const app = createApp({ apiKeys: [KEY, "second-key-0123456789"], maxBatchSize: 3, bodyLimit: "1kb" });

const attempt = (overrides: Record<string, unknown> = {}) => ({
  userId: "1234",
  lomdaId: "57",
  attempt: 1,
  lastActivityAt: "2026-12-10T10:00:00Z",
  status: "incomplete",
  ...overrides,
});

describe("authentication", () => {
  it("rejects a request without an API key", async () => {
    const res = await request(app).post("/api/v1/attempts").send(attempt());
    expect(res.status).toBe(401);
    expect(saveAttempts).not.toHaveBeenCalled();
  });

  it("rejects a wrong API key", async () => {
    const res = await request(app).post("/api/v1/attempts").set("x-api-key", "wrong-key-0123456789").send(attempt());
    expect(res.status).toBe(401);
  });

  it("accepts any configured key", async () => {
    const res = await request(app).post("/api/v1/attempts").set("x-api-key", "second-key-0123456789").send(attempt());
    expect(res.status).toBe(200);
  });
});

describe("POST /api/v1/attempts", () => {
  beforeEach(() => {
    vi.mocked(saveAttempts).mockClear();
  });

  it.each([
    ["one record", attempt()],
    ["an array", [attempt(), attempt({ attempt: 2 })]],
    ["{ items: [...] }", { items: [attempt(), attempt({ attempt: 2 })] }],
  ])("accepts %s", async (_name, body) => {
    const res = await request(app).post("/api/v1/attempts").set("x-api-key", KEY).send(body);
    const count = Array.isArray(body) ? body.length : "items" in body ? body.items.length : 1;
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: count, saved: count, ignoredStale: 0 });
    expect(saveAttempts).toHaveBeenCalledOnce();
  });

  it("passes cleaned values to the save step", async () => {
    await request(app)
      .post("/api/v1/attempts")
      .set("x-api-key", KEY)
      .send(attempt({ score: "", totalTimeSec: "0000:10:00" }));
    const [items] = vi.mocked(saveAttempts).mock.calls[0];
    expect(items[0]).toMatchObject({ score: null, totalTimeSec: 600, lastActivityAt: new Date("2026-12-10T10:00:00Z") });
  });

  it("saves nothing if any record is invalid, and says which", async () => {
    const res = await request(app)
      .post("/api/v1/attempts")
      .set("x-api-key", KEY)
      .send([attempt(), attempt({ score: 150 }), attempt({ status: undefined })]);
    expect(res.status).toBe(400);
    expect(saveAttempts).not.toHaveBeenCalled();
    expect(res.body.errors).toEqual([
      { index: 1, issues: [{ field: "score", message: expect.any(String) }] },
      { index: 2, issues: [{ field: "status", message: expect.any(String) }] },
    ]);
  });

  it("rejects a batch over the limit", async () => {
    const res = await request(app).post("/api/v1/attempts").set("x-api-key", KEY).send([attempt(), attempt(), attempt(), attempt()]);
    expect(res.status).toBe(413);
  });

  it("rejects an empty batch", async () => {
    const res = await request(app).post("/api/v1/attempts").set("x-api-key", KEY).send([]);
    expect(res.status).toBe(400);
  });

  it("rejects a body that is not JSON", async () => {
    const res = await request(app)
      .post("/api/v1/attempts")
      .set("x-api-key", KEY)
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not valid JSON/);
  });

  it("rejects a body over the size limit", async () => {
    const res = await request(app)
      .post("/api/v1/attempts")
      .set("x-api-key", KEY)
      .send(attempt({ lastLocation: "x".repeat(2000) }));
    expect(res.status).toBe(413);
  });
});

describe("other endpoints", () => {
  it.each([
    ["/api/v1/answers", { userId: "1", lomdaId: "2", attempt: 1, index: 0, questionId: "q01", result: "correct" }],
    ["/api/v1/lomdot", { lomdaId: "2", lomdaName: "עזרה ראשונה", moodleCourseId: "9" }],
    ["/api/v1/users", { userId: "1", unit: "יחידה א" }],
  ])("%s accepts a valid record", async (path, body) => {
    const res = await request(app).post(path).set("x-api-key", KEY).send(body);
    expect(res.status).toBe(200);
    expect(res.body.saved).toBe(1);
  });

  it("answers 404 for an unknown path", async () => {
    const res = await request(app).post("/api/v1/unknown").set("x-api-key", KEY).send({});
    expect(res.status).toBe(404);
  });

  it("reports health without an API key", async () => {
    const res = await request(app).get("/api/health");
    // No database in this test file.
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "degraded", db: "disconnected" });
  });
});
