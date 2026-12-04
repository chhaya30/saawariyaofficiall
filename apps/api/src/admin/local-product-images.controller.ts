import { Controller, Get, Header, NotFoundException, Param, ParseUUIDPipe, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isDevelopmentLocalStorage } from './product-image-storage';
import { LocalProductImageStorageService } from './local-product-image-storage.service';

@Controller('uploads')
export class LocalProductImagesController {
  constructor(
    private readonly config: ConfigService,
    private readonly storage: LocalProductImageStorageService,
  ) {}

  @Get(':productId/:fileName')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  @Header('X-Content-Type-Options', 'nosniff')
  async getImage(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Param('fileName') fileName: string,
  ) {
    if (!isDevelopmentLocalStorage(
      this.config.get<string>('IMAGE_STORAGE_DRIVER'),
      this.config.get<string>('NODE_ENV'),
    )) {
      throw new NotFoundException('Image not found');
    }

    const image = await this.storage.readProductImage(productId, fileName);
    return new StreamableFile(image.buffer, { type: image.mime, disposition: 'inline' });
  }
}
