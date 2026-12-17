import dotenv from "dotenv";
import { createApp } from "./app";
import { connectDB, disconnectDB } from "./config/db";
import { loadEnv } from "./config/env";
import { ensureIndexes } from "./models";

async function main(): Promise<void> {
  dotenv.config({ quiet: true });
  const env = loadEnv();

  await connectDB(env.MONGO_URI);
  await ensureIndexes();

  const app = createApp({ apiKeys: env.API_KEYS, maxBatchSize: env.MAX_BATCH_SIZE, bodyLimit: env.BODY_LIMIT });
  const server = app.listen(env.PORT, () => {
    console.info(`Lomdot analytics server listening on port ${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.info(`${signal} received, shutting down`);
    server.close(() => {
      disconnectDB()
        .catch((error: unknown) => console.error("Error closing MongoDB connection", error))
        .finally(() => process.exit(0));
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
