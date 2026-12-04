import 'dotenv/config';
import { hash } from 'bcrypt';
import { Prisma, PrismaClient } from '@prisma/client';
import { promptSecret } from './prompt-secret';

const prisma = new PrismaClient();

async function main() {
  if (await prisma.user.count({ where: { role: 'ADMIN', isActive: true } })) {
    console.log('An active administrator already exists; no changes were made.');
    return;
  }

  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Set a valid BOOTSTRAP_ADMIN_EMAIL in the API environment before running admin setup.');
  }

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new Error('The configured email already belongs to an account; no account or role changes were made.');
  }

  const password = await promptSecret('New administrator password (input hidden): ');
  const confirmation = await promptSecret('Confirm administrator password (input hidden): ');
  if (password !== confirmation) throw new Error('Passwords do not match.');
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Use a password of at least 12 characters and no more than 72 UTF-8 bytes.');
  }

  const passwordHash = await hash(password, 12);

  try {
    const result = await prisma.$transaction(async (tx) => {
      if (await tx.user.count({ where: { role: 'ADMIN', isActive: true } })) return 'admin-exists' as const;
      if (await tx.user.findUnique({ where: { email }, select: { id: true } })) return 'email-exists' as const;

      await tx.user.create({
        data: { name: 'Saawariya Administrator', email, passwordHash, role: 'ADMIN' },
        select: { id: true },
      });
      return 'created' as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (result === 'admin-exists') {
      console.log('An active administrator already exists; no changes were made.');
      return;
    }
    if (result === 'email-exists') {
      throw new Error('The configured email already belongs to an account; no account or role changes were made.');
    }
    console.log('Administrator account created. Sign in at /admin/login.');
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) {
      throw new Error('Administrator setup conflicted with another account change; no duplicate administrator was created. Run the command again to check current state.');
    }
    throw error;
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Administrator setup failed.');
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
