import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { validateImageFile } from './product-image-storage';
import type { ProductImageStorage, StoredImage, UploadedImageFile } from './product-image-storage';

const uuidPattern = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const ownedKeyPattern = new RegExp(`^(${uuidPattern})/(${uuidPattern})\\.(jpg|png|webp)$`, 'i');

export type { StoredImage, UploadedImageFile } from './product-image-storage';
type StorageConfiguration = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
};
type S3Command = Parameters<S3Client['send']>[0];

@Injectable()
export class R2StorageService implements ProductImageStorage {
  private client?: S3Client;

  constructor(private readonly config: ConfigService) {}

  validateImage(file: UploadedImageFile) {
    return validateImageFile(file);
  }

  async uploadProductImage(productId: string, file: UploadedImageFile): Promise<StoredImage> {
    const detectedType = this.validateImage(file);
    const configuration = this.configuration();
    const path = `${productId}/${randomUUID()}.${detectedType.extension}`;
    const url = `${configuration.publicBaseUrl}/${path.split('/').map(encodeURIComponent).join('/')}`;

    try {
      await this.clientFor(configuration).send(new PutObjectCommand({
        Bucket: configuration.bucket,
        Key: path,
        Body: file.buffer,
        ContentLength: file.size,
        ContentType: detectedType.mime,
        CacheControl: 'public, max-age=31536000, immutable',
      }));
    } catch {
      throw new BadGatewayException('Could not upload the image to Cloudflare R2 storage');
    }

    return { path, url };
  }

  async deleteProductImage(path: string, productId: string) {
    this.assertOwnedKey(path, productId);
    const configuration = this.configuration();
    try {
      await this.clientFor(configuration).send(new DeleteObjectCommand({
        Bucket: configuration.bucket,
        Key: path,
      }));
    } catch {
      throw new BadGatewayException('Could not remove the unreferenced image from Cloudflare R2 storage');
    }
  }

  getOwnedProductImagePath(imageUrl: string, productId: string) {
    const configuration = this.configuration(false);
    if (!configuration) return null;

    let image: URL;
    let base: URL;
    try {
      image = new URL(imageUrl);
      base = new URL(configuration.publicBaseUrl);
    } catch {
      return null;
    }
    if (image.origin !== base.origin || image.username || image.password || image.search || image.hash) return null;

    const basePath = base.pathname.replace(/\/+$/, '');
    const prefix = `${basePath}/`;
    if (!image.pathname.startsWith(prefix)) return null;

    let path: string;
    try {
      path = decodeURIComponent(image.pathname.slice(prefix.length));
    } catch {
      return null;
    }
    try {
      this.assertOwnedKey(path, productId);
      return path;
    } catch {
      return null;
    }
  }

  private assertOwnedKey(path: string, productId: string) {
    const match = ownedKeyPattern.exec(path);
    if (!match || match[1] !== productId) {
      throw new BadRequestException('The image key is not owned by this product');
    }
  }

  private clientFor(configuration: StorageConfiguration) {
    if (!this.client) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${configuration.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: configuration.accessKeyId,
          secretAccessKey: configuration.secretAccessKey,
        },
      });
    }
    return this.client;
  }

  private configuration(): StorageConfiguration;
  private configuration(required: false): StorageConfiguration | null;
  private configuration(required = true): StorageConfiguration | null {
    const accountId = this.config.get<string>('R2_ACCOUNT_ID')?.trim() || '';
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID')?.trim() || '';
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY')?.trim() || '';
    const bucket = this.config.get<string>('R2_BUCKET_NAME')?.trim() || '';
    const rawPublicBaseUrl = this.config.get<string>('R2_PUBLIC_BASE_URL')?.trim() || '';
    const values = [accountId, accessKeyId, secretAccessKey, bucket, rawPublicBaseUrl];

    if (!values.some(Boolean) && !required) return null;
    if (values.some(value => !value)) {
      throw new ServiceUnavailableException('Cloudflare R2 image storage is not fully configured on the API');
    }

    let publicBaseUrl: URL;
    try {
      publicBaseUrl = new URL(rawPublicBaseUrl);
    } catch {
      throw new ServiceUnavailableException('Cloudflare R2 image storage configuration is invalid');
    }
    const validBucket = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)
      && !bucket.includes('..')
      && !/^\d{1,3}(\.\d{1,3}){3}$/.test(bucket);
    if (!/^[a-f0-9]{32}$/i.test(accountId) || !validBucket || publicBaseUrl.protocol !== 'https:' ||
      publicBaseUrl.username || publicBaseUrl.password || publicBaseUrl.search || publicBaseUrl.hash) {
      throw new ServiceUnavailableException('Cloudflare R2 image storage configuration is invalid');
    }

    return {
      accountId,
      accessKeyId,
      secretAccessKey,
      bucket,
      publicBaseUrl: publicBaseUrl.toString().replace(/\/+$/, ''),
    };
  }

}
