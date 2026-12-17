import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  MONGO_URI: z.string({ error: "MONGO_URI is required" }).trim().min(1, "MONGO_URI is required"),
  API_KEYS: z
    .string({ error: "API_KEYS is required" })
    .min(1, "API_KEYS is required")
    .transform((value) =>
      value
        .split(",")
        .map((key) => key.trim())
        .filter(Boolean),
    )
    .refine((keys) => keys.length > 0, "API_KEYS must contain at least one key")
    .refine((keys) => keys.every((key) => key.length >= 16), "Each API key must be at least 16 characters"),
  MAX_BATCH_SIZE: z.coerce.number().int().positive().default(1000),
  BODY_LIMIT: z.string().trim().min(1).default("5mb"),
});

export type Env = z.infer<typeof EnvSchema>;

/** Reads and checks the settings. Throws one error that lists every problem. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `- ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid configuration:\n${problems.join("\n")}`);
  }
  return result.data;
}
