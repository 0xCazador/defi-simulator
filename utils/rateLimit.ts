/**
 * Fixed-window, in-memory rate limiter.
 *
 * Best effort: each serverless instance counts separately, so this stops a
 * single client hammering a warm instance, not a distributed flood. Use a
 * CDN/WAF rule for that.
 */
export const createRateLimiter = ({
  limit,
  windowMs,
  maxKeys = 10_000,
}: {
  limit: number;
  windowMs: number;
  /** bounds memory when requests come from many keys */
  maxKeys?: number;
}) => {
  const windows = new Map<string, { count: number; resetAt: number }>();

  /** Count one request; false when `key` is over its limit. */
  return (key: string, now: number = Date.now()): boolean => {
    const current = windows.get(key);
    if (current && current.resetAt > now) {
      current.count += 1;
      return current.count <= limit;
    }
    if (windows.size >= maxKeys) {
      windows.forEach((entry, entryKey) => {
        if (entry.resetAt <= now) windows.delete(entryKey);
      });
      // Still full of live windows: drop the oldest rather than grow.
      if (windows.size >= maxKeys)
        windows.delete(windows.keys().next().value as string);
    }
    windows.delete(key);
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  };
};
