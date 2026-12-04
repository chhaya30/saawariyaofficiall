import { BadRequestException } from '@nestjs/common';

export const PRODUCT_IMAGE_STORAGE = Symbol('PRODUCT_IMAGE_STORAGE');

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

export type UploadedImageFile = {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
};

export type StoredImage = { path: string; url: string };
export type DetectedImageType = { mime: string; extension: string };

export interface ProductImageStorage {
  validateImage(file: UploadedImageFile): DetectedImageType;
  uploadProductImage(productId: string, file: UploadedImageFile): Promise<StoredImage>;
  deleteProductImage(path: string, productId: string): Promise<void>;
  getOwnedProductImagePath(imageUrl: string, productId: string): string | null;
}

const imageTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', extension: 'png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', extension: 'jpg' };
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', extension: 'webp' };
  }
  return null;
}

export function validateImageFile(file: UploadedImageFile): DetectedImageType {
  if (!file?.buffer?.length || file.size !== file.buffer.length) {
    throw new BadRequestException('The uploaded image is empty or invalid');
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) throw new BadRequestException('Images must be 5 MB or smaller');

  const detectedType = detectImageType(file.buffer);
  if (!detectedType || detectedType.mime !== file.mimetype || !imageTypes.has(file.mimetype)) {
    throw new BadRequestException('Upload a valid JPEG, PNG, or WebP image');
  }
  return detectedType;
}

export function selectProductImageStorage(
  driver: string | undefined,
  nodeEnvironment: string | undefined,
  localStorage: ProductImageStorage,
  r2Storage: ProductImageStorage,
): ProductImageStorage {
  const selectedDriver = driver?.trim().toLowerCase() || 'r2';
  if (selectedDriver === 'r2') return r2Storage;
  if (selectedDriver === 'local') {
    if (!isDevelopmentLocalStorage(driver, nodeEnvironment)) {
      throw new Error('Local product image storage is available only in development');
    }
    return localStorage;
  }
  throw new Error('IMAGE_STORAGE_DRIVER must be either "r2" or development-only "local"');
}

export function isDevelopmentLocalStorage(driver: string | undefined, nodeEnvironment: string | undefined) {
  return driver?.trim().toLowerCase() === 'local' && nodeEnvironment?.trim().toLowerCase() === 'development';
}
