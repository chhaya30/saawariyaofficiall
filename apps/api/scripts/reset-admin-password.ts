import 'dotenv/config';
import { hash } from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { promptSecret } from './prompt-secret';

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Pass the registered ADMIN email as the command argument.');
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true, isActive: true },
  });
  if (!user || user.role !== 'ADMIN' || !user.isActive) {
    throw new Error('No active ADMIN account matches that email; no changes were made.');
  }

  const password = await promptSecret('New administrator password (input hidden): ');
  const confirmation = await promptSecret('Confirm administrator password (input hidden): ');
  if (password !== confirmation) throw new Error('Passwords do not match; no changes were made.');
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Use a password of at least 12 characters and no more than 72 UTF-8 bytes; no changes were made.');
  }

  const passwordHash = await hash(password, 12);
  const result = await prisma.user.updateMany({
    where: { id: user.id, email: user.email, role: 'ADMIN', isActive: true },
    data: { passwordHash },
  });
  if (result.count !== 1) {
    throw new Error('The account changed during reset; no password was updated.');
  }
  console.log('Password updated for the existing active ADMIN account. Sign in with the new password.');
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Administrator password reset failed.');
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
