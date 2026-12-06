import { Request, Response, NextFunction } from 'express';

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();
let configuredLimitPerMinute = 60;
let blockedRequestsCount = 0;

export function setRateLimitPerMinute(limit: number): void {
  if (Number.isFinite(limit) && limit >= 10 && limit <= 600) {
    configuredLimitPerMinute = Math.floor(limit);
  }
}

export function getRateLimiterStats(): {
  limitPerMinute: number;
  activeClients: number;
  blockedRequests: number;
} {
  return {
    limitPerMinute: configuredLimitPerMinute,
    activeClients: buckets.size,
    blockedRequests: blockedRequestsCount,
  };
}

export function apiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const windowMs = 60_000;
  const clientKey = req.ip || req.socket.remoteAddress || 'unknown';

  const bucket = buckets.get(clientKey) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

  if (bucket.timestamps.length >= configuredLimitPerMinute) {
    blockedRequestsCount += 1;
    res.setHeader('Retry-After', '60');
    res.status(429).json({
      error: `Rate limit exceeded (${configuredLimitPerMinute} requests/min). Please retry shortly.`,
    });
    return;
  }

  bucket.timestamps.push(now);
  buckets.set(clientKey, bucket);
  next();
}
