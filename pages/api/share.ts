import type { NextApiRequest, NextApiResponse } from "next";

import { validateSharePayload } from "../../utils/shareCard";
import { createRateLimiter } from "../../utils/rateLimit";
import { putShare } from "../../utils/shareStore";

const allowedMethods = ["POST", "OPTIONS"];

/** Payloads are capped at 32 KB; refuse to even parse much more than that. */
export const config = { api: { bodyParser: { sizeLimit: "64kb" } } };

/** Every mint is a permanent write to blob storage. Over the limit, the client
 * falls back to an inline link, so a busy user can still share. */
const allowMint = createRateLimiter({ limit: 20, windowMs: 60_000 });

/** Set by Netlify and not forgeable by clients, unlike X-Forwarded-For. */
const getClientIp = (req: NextApiRequest): string => {
  const ip = req.headers["x-nf-client-connection-ip"];
  return (
    (typeof ip === "string" && ip) || req.socket?.remoteAddress || "unknown"
  );
};

/** Reject cross-site mints and bare scripts. Browsers put Origin on every
 * POST, same-origin ones included. */
const isSameOrigin = (req: NextApiRequest): boolean => {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
};

/**
 * Mint a share snapshot: validate, store in Netlify Blobs, return the ID.
 * On storage failure returns `{ id: null }` so the client falls back to the
 * long inline-payload URL — a Blobs outage degrades URLs, never sharing.
 */
const handler = async (_req: NextApiRequest, res: NextApiResponse) => {
  try {
    if (!allowedMethods.includes(_req.method!)) {
      res.status(405).send({ message: "Method not allowed." });
      return;
    }
    if (!isSameOrigin(_req)) {
      res.status(403).json({ message: "Forbidden." });
      return;
    }
    if (!allowMint(getClientIp(_req))) {
      res.setHeader("Retry-After", "60");
      res.status(429).json({ message: "Too many requests." });
      return;
    }
    const body =
      typeof _req.body === "string" ? JSON.parse(_req.body) : _req.body;
    const payload = validateSharePayload(body);
    if (!payload) {
      res.status(400).json({ message: "Invalid share payload." });
      return;
    }
    try {
      const id = await putShare(payload);
      res.status(200).json({ id });
    } catch (err) {
      console.error("Share mint failed, client will fall back inline:", err);
      res.status(200).json({ id: null });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to create share." });
  }
};

export default handler;
