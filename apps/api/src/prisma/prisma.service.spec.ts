import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaService } from './prisma.service';

test('Prisma lifecycle hooks connect and disconnect the client', async () => {
  const prisma = Object.create(PrismaService.prototype) as PrismaService;
  const calls: string[] = [];

  prisma.$connect = async () => {
    calls.push('connect');
  };
  prisma.$disconnect = async () => {
    calls.push('disconnect');
  };

  await prisma.onModuleInit();
  await prisma.onModuleDestroy();

  assert.deepEqual(calls, ['connect', 'disconnect']);
});
