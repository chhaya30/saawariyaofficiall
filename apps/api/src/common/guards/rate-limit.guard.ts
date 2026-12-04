import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request } from 'express';

type Bucket = { count: number; resetAt: number };

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const route = req.originalUrl.split('?')[0];
    const sensitive = /^\/api\/v1\/(auth\/(login|register)|checkout|cart\/activity\/guest|payments\/razorpay\/webhook)/.test(
      route,
    );
    const limit = sensitive ? 20 : 300;
    const windowMs = 60_000;
    const key = `${ip}:${sensitive ? route : 'global'}`;
    const current = this.buckets.get(key);
    if (!current || current.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
    } else {
      current.count++;
      if (current.count > limit) {
        throw new HttpException(
          'Too many requests',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    if (this.buckets.size > 5000) {
      for (const [bucketKey, bucket] of this.buckets) {
        if (bucket.resetAt <= now) this.buckets.delete(bucketKey);
      }
    }
    return true;
  }
}
