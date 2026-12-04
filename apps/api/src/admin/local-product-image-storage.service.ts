import { constants, existsSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { lstat, mkdir, open, unlink, writeFile } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { detectImageType, MAX_IMAGE_SIZE_BYTES, validateImageFile } from './product-image-storage';
import type { ProductImageStorage, StoredImage, UploadedImageFile } from './product-image-storage';

const uuidPattern = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const productIdPattern = new RegExp(`^${uuidPattern}$`, 'i');
const fileNamePattern = new RegExp(`^(${uuidPattern})\\.(jpg|png|webp)$`, 'i');
const ownedKeyPattern = new RegExp(`^(${uuidPattern})/(${uuidPattern})\\.(jpg|png|webp)$`, 'i');
const localUploadsPublicPath = '/api/v1/uploads';

export const LOCAL_UPLOADS_ROOT = Symbol('LOCAL_UPLOADS_ROOT');

export type LocalImageFile = { buffer: Buffer; mime: string };

export function defaultLocalUploadsRoot() {
  let directory = resolve(__dirname);
  while (true) {
    if (existsSync(join(directory, 'package.json')) && existsSync(join(directory, 'prisma', 'schema.prisma'))) {
      return join(directory, 'uploads');
    }
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  throw new Error('Could not locate the API package root for local image storage');
}

@Injectable()
export class LocalProductImageStorageService implements ProductImageStorage {
  private readonly uploadsRoot: string;

  constructor(
    private readonly config: ConfigService,
    @Optional() @Inject(LOCAL_UPLOADS_ROOT) uploadsRoot?: string,
  ) {
    this.uploadsRoot = resolve(uploadsRoot ?? defaultLocalUploadsRoot());
  }

  validateImage(file: UploadedImageFile) {
    return validateImageFile(file);
  }

  async uploadProductImage(productId: string, file: UploadedImageFile): Promise<StoredImage> {
    const detectedType = this.validateImage(file);
    this.assertProductId(productId);
    const publicBaseUrl = this.publicBaseUrl();
    const fileName = `${randomUUID()}.${detectedType.extension}`;
    const path = `${productId.toLowerCase()}/${fileName}`;
    const filePath = this.resolveObjectPath(path, productId);

    await mkdir(this.uploadsRoot, { recursive: true, mode: 0o700 });
    await this.assertDirectory(this.uploadsRoot);
    await this.ensureProductDirectory(productId);
    await writeFile(filePath, file.buffer, { flag: 'wx', mode: 0o600 });

    return {
      path,
      url: `${publicBaseUrl}/${path.split('/').map(encodeURIComponent).join('/')}`,
    };
  }

  async readProductImage(productId: string, fileName: string): Promise<LocalImageFile> {
    this.assertProductIdForRead(productId);
    const match = fileNamePattern.exec(fileName);
    if (!match) throw new NotFoundException('Image not found');
    const filePath = this.resolveObjectPath(`${productId}/${fileName}`, productId);

    await this.assertDirectory(this.uploadsRoot, true);
    await this.assertDirectory(dirname(filePath), true);

    let pathStat: Stats;
    try {
      pathStat = await lstat(filePath);
    } catch (error) {
      if (isNodeError(error, 'ENOENT') || isNodeError(error, 'ELOOP')) {
        throw new NotFoundException('Image not found');
      }
      throw error;
    }
    if (pathStat.isSymbolicLink() || !pathStat.isFile() || pathStat.size > MAX_IMAGE_SIZE_BYTES) {
      throw new NotFoundException('Image not found');
    }

    let handle: FileHandle;
    try {
      handle = await open(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    } catch (error) {
      if (isNodeError(error, 'ENOENT') || isNodeError(error, 'ELOOP')) {
        throw new NotFoundException('Image not found');
      }
      throw error;
    }

    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > MAX_IMAGE_SIZE_BYTES) throw new NotFoundException('Image not found');
      const buffer = await handle.readFile();
      const detectedType = detectImageType(buffer);
      if (!detectedType || detectedType.extension !== match[2].toLowerCase() || buffer.length > MAX_IMAGE_SIZE_BYTES) {
        throw new NotFoundException('Image not found');
      }
      return { buffer, mime: detectedType.mime };
    } finally {
      await handle.close();
    }
  }

  async deleteProductImage(path: string, productId: string): Promise<void> {
    this.assertOwnedKey(path, productId);
    const filePath = this.resolveObjectPath(path, productId);

    try {
      await this.assertDirectory(this.uploadsRoot, true);
      await this.assertDirectory(dirname(filePath), true);
      const stat = await lstat(filePath);
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new ServiceUnavailableException('Local image storage contains an invalid file');
      }
      await unlink(filePath);
    } catch (error) {
      if (error instanceof NotFoundException) return;
      if (isNodeError(error, 'ENOENT')) return;
      throw error;
    }
  }

  getOwnedProductImagePath(imageUrl: string, productId: string): string | null {
    this.assertProductId(productId);
    const publicBaseUrl = this.publicBaseUrl(false);
    if (!publicBaseUrl) return null;

    let image: URL;
    let base: URL;
    try {
      image = new URL(imageUrl);
      base = new URL(publicBaseUrl);
    } catch {
      return null;
    }
    if (image.origin !== base.origin || image.username || image.password || image.search || image.hash) return null;

    const basePath = base.pathname.replace(/\/+$/, '');
    if (basePath !== localUploadsPublicPath || !image.pathname.startsWith(`${basePath}/`)) return null;

    let path: string;
    try {
      path = decodeURIComponent(image.pathname.slice(basePath.length + 1));
      this.assertOwnedKey(path, productId);
    } catch {
      return null;
    }
    return path;
  }

  private publicBaseUrl(): string;
  private publicBaseUrl(required: false): string | null;
  private publicBaseUrl(required = true): string | null {
    const raw = this.config.get<string>('LOCAL_UPLOADS_PUBLIC_BASE_URL')?.trim() || '';
    if (!raw && !required) return null;
    if (!raw) throw new ServiceUnavailableException('Local image storage public URL is not configured');

    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new ServiceUnavailableException('Local image storage public URL is invalid');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
      url.pathname.replace(/\/+$/, '') !== localUploadsPublicPath) {
      throw new ServiceUnavailableException('Local image storage public URL is invalid');
    }
    return url.toString().replace(/\/+$/, '');
  }

  private assertProductId(productId: string) {
    if (!productIdPattern.test(productId)) throw new BadRequestException('Invalid product ID');
  }

  private assertProductIdForRead(productId: string) {
    if (!productIdPattern.test(productId)) throw new NotFoundException('Image not found');
  }

  private assertOwnedKey(path: string, productId: string) {
    const match = ownedKeyPattern.exec(path);
    if (!match || match[1].toLowerCase() !== productId.toLowerCase()) {
      throw new BadRequestException('The image key is not owned by this product');
    }
  }

  private resolveObjectPath(path: string, productId: string) {
    this.assertOwnedKey(path, productId);
    const [directory, fileName] = path.split('/');
    const filePath = resolve(this.uploadsRoot, directory, fileName);
    const relativePath = relative(this.uploadsRoot, filePath);
    if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
      throw new BadRequestException('Invalid image path');
    }
    return filePath;
  }

  private async ensureProductDirectory(productId: string) {
    const directory = resolve(this.uploadsRoot, productId.toLowerCase());
    try {
      await mkdir(directory, { mode: 0o700 });
    } catch (error) {
      if (!isNodeError(error, 'EEXIST')) throw error;
    }
    await this.assertDirectory(directory);
  }

  private async assertDirectory(directory: string, notFound = false) {
    let stat: Stats;
    try {
      stat = await lstat(directory);
    } catch (error) {
      if (notFound && isNodeError(error, 'ENOENT')) throw new NotFoundException('Image not found');
      throw error;
    }
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new ServiceUnavailableException('Local image storage directory is invalid');
    }
  }
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === code;
}
