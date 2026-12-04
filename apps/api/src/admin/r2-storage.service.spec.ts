import assert from 'node:assert/strict';
import test from 'node:test';
import { BadGatewayException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { AdminService } from './admin.service';
import { R2StorageService, UploadedImageFile } from './r2-storage.service';

const PRODUCT_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_PRODUCT_ID = '00000000-0000-4000-8000-000000000002';
const OBJECT_ID = '00000000-0000-4000-8000-000000000003';
const PUBLIC_BASE_URL = 'https://images.example.test/catalogue';
type S3Command = Parameters<S3Client['send']>[0];

function createStorage(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string | undefined> = {
    R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
    R2_ACCESS_KEY_ID: 'test-access-key-id',
    R2_SECRET_ACCESS_KEY: 'test-secret-not-a-real-credential',
    R2_BUCKET_NAME: 'saawariya-test-images',
    R2_PUBLIC_BASE_URL: PUBLIC_BASE_URL,
    ...overrides,
  };
  return new R2StorageService({ get: (name: string) => values[name] } as never);
}

function pngFile(): UploadedImageFile {
  const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return { buffer, mimetype: 'image/png', size: buffer.length, originalname: 'sample.png' };
}

test('uploads a validated image to R2 and returns its public URL', async t => {
  const commands: S3Command[] = [];
  t.mock.method(S3Client.prototype, 'send', async (command: S3Command) => {
    commands.push(command);
    return {};
  });

  const stored = await createStorage().uploadProductImage(PRODUCT_ID, pngFile());

  assert.match(stored.path, new RegExp(`^${PRODUCT_ID}/[0-9a-f-]{36}\\.png$`));
  assert.equal(stored.url, `${PUBLIC_BASE_URL}/${stored.path}`);
  assert.equal(commands.length, 1);
  assert.ok(commands[0] instanceof PutObjectCommand);
  if (!(commands[0] instanceof PutObjectCommand)) return;
  assert.equal(commands[0].input.Bucket, 'saawariya-test-images');
  assert.equal(commands[0].input.Key, stored.path);
  assert.equal(commands[0].input.ContentType, 'image/png');
  assert.equal(commands[0].input.ContentLength, pngFile().size);
  assert.equal(commands[0].input.CacheControl, 'public, max-age=31536000, immutable');
});

test('validates JPEG, PNG and WebP signatures, sizes and MIME types', () => {
  const storage = createStorage();
  const jpg = Buffer.from([0xff, 0xd8, 0xff]);
  const png = pngFile().buffer;
  const webp = Buffer.from('RIFF0000WEBP');

  assert.deepEqual(storage.validateImage({ buffer: jpg, mimetype: 'image/jpeg', size: jpg.length, originalname: 'x.jpg' }), {
    mime: 'image/jpeg',
    extension: 'jpg',
  });
  assert.deepEqual(storage.validateImage({ buffer: png, mimetype: 'image/png', size: png.length, originalname: 'x.png' }), {
    mime: 'image/png',
    extension: 'png',
  });
  assert.deepEqual(storage.validateImage({ buffer: webp, mimetype: 'image/webp', size: webp.length, originalname: 'x.webp' }), {
    mime: 'image/webp',
    extension: 'webp',
  });
  assert.throws(() => storage.validateImage({ buffer: Buffer.alloc(0), mimetype: 'image/png', size: 0, originalname: 'empty.png' }), BadRequestException);
  assert.throws(() => storage.validateImage({ buffer: png, mimetype: 'image/jpeg', size: png.length, originalname: 'mismatch.jpg' }), BadRequestException);
  assert.throws(() => storage.validateImage({ buffer: Buffer.alloc(5 * 1024 * 1024 + 1), mimetype: 'image/png', size: 5 * 1024 * 1024 + 1, originalname: 'large.png' }), BadRequestException);
});

test('returns a safe configuration error when R2 is not configured', async () => {
  const storage = createStorage({
    R2_ACCOUNT_ID: undefined,
    R2_ACCESS_KEY_ID: undefined,
    R2_SECRET_ACCESS_KEY: undefined,
    R2_BUCKET_NAME: undefined,
    R2_PUBLIC_BASE_URL: undefined,
  });

  await assert.rejects(storage.uploadProductImage(PRODUCT_ID, pngFile()), ServiceUnavailableException);
  assert.equal(storage.getOwnedProductImagePath(`https://images.unsplash.com/${PRODUCT_ID}/${OBJECT_ID}.png`, PRODUCT_ID), null);
});

test('surfaces R2 upload failures without exposing provider details', async t => {
  t.mock.method(S3Client.prototype, 'send', async () => {
    throw new Error('mock network failure');
  });

  await assert.rejects(createStorage().uploadProductImage(PRODUCT_ID, pngFile()), error =>
    error instanceof BadGatewayException && error.message === 'Could not upload the image to Cloudflare R2 storage',
  );
});

test('deletes only application-owned keys under the configured public base URL and product prefix', async t => {
  const commands: S3Command[] = [];
  t.mock.method(S3Client.prototype, 'send', async (command: S3Command) => {
    commands.push(command);
    return {};
  });
  const storage = createStorage();
  const key = `${PRODUCT_ID}/${OBJECT_ID}.png`;
  const ownedUrl = `${PUBLIC_BASE_URL}/${key}`;

  assert.equal(storage.getOwnedProductImagePath(ownedUrl, PRODUCT_ID), key);
  assert.equal(storage.getOwnedProductImagePath(`${PUBLIC_BASE_URL}/${OTHER_PRODUCT_ID}/${OBJECT_ID}.png`, PRODUCT_ID), null);
  assert.equal(storage.getOwnedProductImagePath(`https://other.example.test/catalogue/${key}`, PRODUCT_ID), null);
  assert.equal(storage.getOwnedProductImagePath(`${ownedUrl}?download=1`, PRODUCT_ID), null);

  await storage.deleteProductImage(key, PRODUCT_ID);
  assert.equal(commands.length, 1);
  assert.ok(commands[0] instanceof DeleteObjectCommand);
  if (!(commands[0] instanceof DeleteObjectCommand)) return;
  assert.equal(commands[0].input.Bucket, 'saawariya-test-images');
  assert.equal(commands[0].input.Key, key);

  await assert.rejects(storage.deleteProductImage(`${OTHER_PRODUCT_ID}/${OBJECT_ID}.png`, PRODUCT_ID), BadRequestException);
  assert.equal(commands.length, 1);
});

test('surfaces R2 deletion failures', async t => {
  t.mock.method(S3Client.prototype, 'send', async () => {
    throw new Error('mock network failure');
  });

  await assert.rejects(createStorage().deleteProductImage(`${PRODUCT_ID}/${OBJECT_ID}.png`, PRODUCT_ID), error =>
    error instanceof BadGatewayException && error.message === 'Could not remove the unreferenced image from Cloudflare R2 storage',
  );
});

test('cleans an uploaded object if the ProductMedia insert fails', async () => {
  const databaseError = new Error('mock media insert failure');
  const removed: Array<{ path: string; productId: string }> = [];
  const storage = {
    validateImage: () => undefined,
    uploadProductImage: async () => ({ path: `${PRODUCT_ID}/${OBJECT_ID}.png`, url: `${PUBLIC_BASE_URL}/${PRODUCT_ID}/${OBJECT_ID}.png` }),
    deleteProductImage: async (path: string, productId: string) => { removed.push({ path, productId }); },
  };
  const tx = { productMedia: { count: async () => 0, create: async () => { throw databaseError; } } };
  const prisma = {
    product: { findUnique: async () => ({ id: PRODUCT_ID }) },
    productMedia: { count: async () => 0 },
    $transaction: async (work: (client: typeof tx) => unknown) => work(tx),
  };
  const service = new AdminService(prisma as never, storage as never);

  await assert.rejects(service.uploadProductMedia(PRODUCT_ID, pngFile()), error => error === databaseError);
  assert.deepEqual(removed, [{ path: `${PRODUCT_ID}/${OBJECT_ID}.png`, productId: PRODUCT_ID }]);
});

test('reports when upload cleanup also fails', async () => {
  const storage = {
    validateImage: () => undefined,
    uploadProductImage: async () => ({ path: `${PRODUCT_ID}/${OBJECT_ID}.png`, url: `${PUBLIC_BASE_URL}/${PRODUCT_ID}/${OBJECT_ID}.png` }),
    deleteProductImage: async () => { throw new BadGatewayException('mock R2 delete failure'); },
  };
  const tx = { productMedia: { count: async () => 0, create: async () => { throw new Error('mock media insert failure'); } } };
  const prisma = {
    product: { findUnique: async () => ({ id: PRODUCT_ID }) },
    productMedia: { count: async () => 0 },
    $transaction: async (work: (client: typeof tx) => unknown) => work(tx),
  };
  const service = new AdminService(prisma as never, storage as never);

  await assert.rejects(service.uploadProductMedia(PRODUCT_ID, pngFile()), error =>
    error instanceof BadGatewayException && error.message.includes('storage cleanup needs administrator attention'),
  );
});

test('does not delete an R2 object while another ProductMedia row references its URL', async () => {
  let objectDeleteCount = 0;
  const storage = {
    getOwnedProductImagePath: () => `${PRODUCT_ID}/${OBJECT_ID}.png`,
    deleteProductImage: async () => { objectDeleteCount += 1; },
  };
  const prisma = {
    productMedia: {
      findFirst: async () => ({ id: 'media-id', url: `${PUBLIC_BASE_URL}/${PRODUCT_ID}/${OBJECT_ID}.png` }),
      delete: async () => undefined,
      count: async () => 1,
    },
  };
  const service = new AdminService(prisma as never, storage as never);

  assert.deepEqual(await service.removeProductMedia(PRODUCT_ID, 'media-id'), { deleted: true });
  assert.equal(objectDeleteCount, 0);
});

test('preserves the ProductMedia row when R2 ownership cannot be checked', async () => {
  let mediaDeleteCount = 0;
  const storage = {
    getOwnedProductImagePath: () => { throw new ServiceUnavailableException('R2 configuration is incomplete'); },
  };
  const prisma = {
    productMedia: {
      findFirst: async () => ({ id: 'media-id', url: `${PUBLIC_BASE_URL}/${PRODUCT_ID}/${OBJECT_ID}.png` }),
      delete: async () => { mediaDeleteCount += 1; },
    },
  };
  const service = new AdminService(prisma as never, storage as never);

  await assert.rejects(service.removeProductMedia(PRODUCT_ID, 'media-id'), ServiceUnavailableException);
  assert.equal(mediaDeleteCount, 0);
});
