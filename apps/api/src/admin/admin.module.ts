import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { CheckoutModule } from '../checkout/checkout.module';
import {
  AdminAnalyticsController, AdminCategoriesController, AdminController, AdminCustomersController, AdminOrdersController,
} from './admin.controller';
import { AdminService } from './admin.service';
import { R2StorageService } from './r2-storage.service';
import {
  defaultLocalUploadsRoot, LOCAL_UPLOADS_ROOT, LocalProductImageStorageService,
} from './local-product-image-storage.service';
import { LocalProductImagesController } from './local-product-images.controller';
import { PRODUCT_IMAGE_STORAGE, selectProductImageStorage } from './product-image-storage';
import { CartActivityModule } from '../cart/cart-activity.module';
@Module({
  imports: [
    JwtModule.registerAsync({ inject: [ConfigService], useFactory: (c: ConfigService) => ({ secret: c.getOrThrow<string>('JWT_SECRET') }) }),
    CheckoutModule,
    CartActivityModule,
  ],
  controllers: [
    AdminController, AdminCategoriesController, AdminOrdersController, AdminCustomersController,
    AdminAnalyticsController, LocalProductImagesController,
  ],
  providers: [
    AdminService,
    R2StorageService,
    LocalProductImageStorageService,
    { provide: LOCAL_UPLOADS_ROOT, useFactory: defaultLocalUploadsRoot },
    {
      provide: PRODUCT_IMAGE_STORAGE,
      inject: [ConfigService, LocalProductImageStorageService, R2StorageService],
      useFactory: (
        config: ConfigService,
        localStorage: LocalProductImageStorageService,
        r2Storage: R2StorageService,
      ) => selectProductImageStorage(
        config.get<string>('IMAGE_STORAGE_DRIVER'),
        config.get<string>('NODE_ENV'),
        localStorage,
        r2Storage,
      ),
    },
  ],
})
export class AdminModule {}
