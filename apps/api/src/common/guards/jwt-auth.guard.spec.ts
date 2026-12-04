import assert from 'node:assert/strict';
import test from 'node:test';
import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

test('rejects anonymous requests before accessing protected services', async () => {
  const guard = new JwtAuthGuard({} as never, {} as never, {} as never);
  const context = {
    switchToHttp: () => ({
      getRequest: () => ({ headers: {} }),
    }),
  } as ExecutionContext;

  await assert.rejects(guard.canActivate(context), UnauthorizedException);
});
