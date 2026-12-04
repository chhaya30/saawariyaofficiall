import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { BadRequestException, NotFoundException, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import { defaultLocalUploadsRoot, LocalProductImageStorageService } from './local-product-image-storage.service';
import { LocalProductImagesController } from './local-product-images.controller';
import { MAX_IMAGE_SIZE_BYTES, selectProductImageStorage } from './product-image-storage';
import type { ProductImageStorage, UploadedImageFile } from './product-image-storage';

const PRODUCT_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_PRODUCT_ID = '00000000-0000-4000-8000-000000000002';
const LOCAL_BASE_URL = 'http://localhost:4000/api/v1/uploads';

test('defaults storage to the API package uploads directory', () => {
  const root = defaultLocalUploadsRoot();

  assert.equal(basename(root), 'uploads');
  assert.equal(basename(dirname(root)), 'api');
});

function createConfig(values: Record<string, string | undefined> = {}) {
  return { get: (name: string) => values[name] };
}

function webpFile(overrides: Partial<UploadedImageFile> = {}): UploadedImageFile {
  const buffer = Buffer.from('RIFF0000WEBP');
  return { buffer, mimetype: 'image/webp', size: buffer.length, originalname: 'client-photo.webp', ...overrides };
}

async function createStorage(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'saawariya-local-images-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return new LocalProductImageStorageService(createConfig({
    LOCAL_UPLOADS_PUBLIC_BASE_URL: LOCAL_BASE_URL,
  }) as never, root);
}

test('stores validated uploads with generated names and serves the detected content type', async t => {
  const storage = await createStorage(t);
  const file = webpFile({ originalname: '..\\unsafe name.webp' });
  const stored = await storage.uploadProductImage(PRODUCT_ID, file);
  const fileName = stored.path.split('/')[1];

  assert.match(stored.path, new RegExp(`^${PRODUCT_ID}/[0-9a-f-]{36}\\.webp$`));
  assert.equal(stored.path.includes('unsafe'), false);
  assert.equal(stored.url, `${LOCAL_BASE_URL}/${stored.path}`);
  assert.deepEqual(await storage.readProductImage(PRODUCT_ID, fileName), { buffer: file.buffer, mime: 'image/webp' });
  assert.equal(storage.getOwnedProductImagePath(stored.url, PRODUCT_ID), stored.path);
  assert.equal(storage.getOwnedProductImagePath(stored.url, OTHER_PRODUCT_ID), null);
});

test('preserves correct content types for JPEG, PNG and WebP retrieval', async t => {
  const storage = await createStorage(t);
  const files = [
    { mimetype: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff]), extension: 'jpg' },
    { mimetype: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), extension: 'png' },
    { mimetype: 'image/webp', buffer: Buffer.from('RIFF0000WEBP'), extension: 'webp' },
  ];

  for (const [index, image] of files.entries()) {
    const stored = await storage.uploadProductImage(PRODUCT_ID, {
      ...image,
      size: image.buffer.length,
      originalname: `image-${index}.${image.extension}`,
    });
    const fileName = stored.path.split('/')[1];
    assert.ok(stored.path.endsWith(`.${image.extension}`));
    assert.equal((await storage.readProductImage(PRODUCT_ID, fileName)).mime, image.mimetype);
  }
});

test('rejects invalid signatures, MIME mismatches, oversized files and unsafe retrieval paths', async t => {
  const storage = await createStorage(t);

  assert.throws(() => storage.validateImage(webpFile({ buffer: Buffer.from('not an image'), size: 12 })), BadRequestException);
  assert.throws(() => storage.validateImage(webpFile({
    buffer: Buffer.alloc(MAX_IMAGE_SIZE_BYTES + 1, 0x41),
    size: MAX_IMAGE_SIZE_BYTES + 1,
  })), BadRequestException);
  await assert.rejects(storage.readProductImage(PRODUCT_ID, '..%2f..%2f.env'), NotFoundException);
  await assert.rejects(storage.deleteProductImage(`../../${PRODUCT_ID}.env`, PRODUCT_ID), BadRequestException);
});

test('deletes only an owned local image and treats a missing file as already deleted', async t => {
  const storage = await createStorage(t);
  const stored = await storage.uploadProductImage(PRODUCT_ID, webpFile());
  const fileName = stored.path.split('/')[1];

  await assert.rejects(storage.deleteProductImage(stored.path, OTHER_PRODUCT_ID), BadRequestException);
  await storage.deleteProductImage(stored.path, PRODUCT_ID);
  await storage.deleteProductImage(stored.path, PRODUCT_ID);
  await assert.rejects(storage.readProductImage(PRODUCT_ID, fileName), NotFoundException);
});

test('requires a valid local public URL before writing files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'saawariya-local-images-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const storage = new LocalProductImageStorageService(createConfig() as never, root);

  await assert.rejects(storage.uploadProductImage(PRODUCT_ID, webpFile()), ServiceUnavailableException);
});

test('selects local storage only for explicit development configuration', () => {
  const localStorage = {} as ProductImageStorage;
  const r2Storage = {} as ProductImageStorage;

  assert.equal(selectProductImageStorage(undefined, 'development', localStorage, r2Storage), r2Storage);
  assert.equal(selectProductImageStorage('r2', 'production', localStorage, r2Storage), r2Storage);
  assert.equal(selectProductImageStorage('local', 'development', localStorage, r2Storage), localStorage);
  assert.throws(() => selectProductImageStorage('local', 'production', localStorage, r2Storage), /only in development/);
  assert.throws(() => selectProductImageStorage('unknown', 'development', localStorage, r2Storage), /IMAGE_STORAGE_DRIVER/);
});

test('serves image bytes with detected MIME type and hides the route outside development-local mode', async t => {
  const storage = await createStorage(t);
  const stored = await storage.uploadProductImage(PRODUCT_ID, webpFile());
  const fileName = stored.path.split('/')[1];
  const localController = new LocalProductImagesController(createConfig({
    NODE_ENV: 'development',
    IMAGE_STORAGE_DRIVER: 'local',
  }) as never, storage);
  const response = await localController.getImage(PRODUCT_ID, fileName);

  assert.ok(response instanceof StreamableFile);
  assert.equal(response.getHeaders().type, 'image/webp');
  assert.equal(response.getHeaders().disposition, 'inline');

  const productionController = new LocalProductImagesController(createConfig({
    NODE_ENV: 'production',
    IMAGE_STORAGE_DRIVER: 'local',
  }) as never, storage);
  await assert.rejects(
    productionController.getImage(PRODUCT_ID, fileName),
    NotFoundException,
  );
});

