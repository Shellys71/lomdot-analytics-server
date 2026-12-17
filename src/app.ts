import express, { type Express } from "express";
import { isDBConnected } from "./config/db";
import { requireApiKey } from "./middleware/apiKey";
import { errorHandler, notFound } from "./middleware/errors";
import { createIngestRouter } from "./routes";

export interface AppConfig {
  apiKeys: readonly string[];
  maxBatchSize: number;
  bodyLimit: string;
}

/** Builds the Express app without starting it, so tests can use it directly. */
export function createApp(config: AppConfig): Express {
  const app = express();
  app.disable("x-powered-by");

  // No API key: lets Moodle, monitoring or a person check the server is up.
  app.get("/api/health", (_req, res) => {
    const db = isDBConnected();
    res.status(db ? 200 : 503).json({ status: db ? "ok" : "degraded", db: db ? "connected" : "disconnected" });
  });

  // The API key is checked before the body is read, so unknown senders cost nothing.
  app.use(
    "/api/v1",
    requireApiKey(config.apiKeys),
    express.json({ limit: config.bodyLimit }),
    createIngestRouter(config.maxBatchSize),
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
