import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

/**
 * Lets a request through only with a known key in the `x-api-key` header.
 * Keys are compared as hashes in constant time, so response timing reveals nothing.
 */
export function requireApiKey(keys: readonly string[]): RequestHandler {
  const allowed = keys.map(digest);
  return (req, res, next) => {
    const provided = req.get("x-api-key");
    if (provided) {
      const candidate = digest(provided);
      if (allowed.some((key) => timingSafeEqual(key, candidate))) {
        next();
        return;
      }
    }
    res.status(401).json({ error: "Missing or invalid API key (header x-api-key)" });
  };
}
