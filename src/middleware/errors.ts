import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ error: `Not found: ${req.method} ${req.path}` });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const type = (error as { type?: string }).type;
  if (type === "entity.parse.failed") {
    res.status(400).json({ error: "Body is not valid JSON" });
    return;
  }
  if (type === "entity.too.large") {
    res.status(413).json({ error: "Body is too large: send fewer records per request" });
    return;
  }
  console.error("[error]", error);
  res.status(500).json({ error: "Internal server error" });
};
