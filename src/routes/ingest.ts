import type { RequestHandler } from "express";
import type { z } from "zod";
import type { SaveResult } from "../services/upsert";

/** Most validation errors listed in one response. */
const MAX_ERRORS_SHOWN = 50;

export interface RecordError {
  /** Position of the record in the request (0 = first). */
  index: number;
  issues: Array<{ field: string; message: string }>;
}

/** A request body may be one record, an array of records, or { "items": [...] }. */
export function toItems(body: unknown): unknown[] | null {
  if (Array.isArray(body)) return body;
  if (typeof body === "object" && body !== null) {
    const items = (body as { items?: unknown }).items;
    if (Array.isArray(items)) return items;
    if (items === undefined && Object.keys(body).length > 0) return [body];
  }
  return null;
}

/**
 * Builds a POST handler that validates every record first and saves only if all are
 * valid. A batch is all-or-nothing on validation, so the sender always knows what was
 * stored. Saving is safe to repeat: resending a batch updates the same records.
 */
export function ingest<S extends z.ZodType>(
  label: string,
  schema: S,
  save: (items: Array<z.output<S>>) => Promise<SaveResult>,
  maxBatchSize: number,
): RequestHandler {
  return async (req, res) => {
    const items = toItems(req.body);
    if (!items) {
      res.status(400).json({
        error: 'Body must be a JSON record, an array of records, or { "items": [...] }, with Content-Type: application/json',
      });
      return;
    }
    if (items.length === 0) {
      res.status(400).json({ error: "No records to save" });
      return;
    }
    if (items.length > maxBatchSize) {
      res.status(413).json({ error: `Too many records: ${items.length}, the limit is ${maxBatchSize} per request` });
      return;
    }

    const valid: Array<z.output<S>> = [];
    const errors: RecordError[] = [];
    items.forEach((item, index) => {
      const result = schema.safeParse(item);
      if (result.success) {
        valid.push(result.data);
      } else {
        errors.push({
          index,
          issues: result.error.issues.map((issue) => ({ field: issue.path.join(".") || "(record)", message: issue.message })),
        });
      }
    });

    if (errors.length > 0) {
      res.status(400).json({
        error: `Validation failed for ${errors.length} of ${items.length} records. Nothing was saved.`,
        errors: errors.slice(0, MAX_ERRORS_SHOWN),
      });
      return;
    }

    const result = await save(valid);
    console.info(`[ingest] ${label}: received=${items.length} ${Object.entries(result).map(([k, v]) => `${k}=${v}`).join(" ")}`);
    res.status(200).json({ received: items.length, ...result });
  };
}
