import type { NextApiHandler } from "next";

/**
 * Serve an API route in development only; in production it answers 404.
 *
 * The app calls the functions in these modules directly from the browser, so
 * nothing needs them over HTTP in production. Left open, they let anyone spend
 * serverless time and RPC quota without logging in or being rate limited.
 */
export const devOnlyRoute =
  (handler: NextApiHandler): NextApiHandler =>
  (req, res) => {
    if (process.env.NODE_ENV === "production") {
      res.status(404).json({ message: "Not found." });
      return undefined;
    }
    return handler(req, res);
  };
