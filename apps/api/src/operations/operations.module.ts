import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { OperationsGateway } from './operations.gateway';
import { CheckoutModule } from '../checkout/checkout.module';

@Module({
  imports: [CheckoutModule, JwtModule.registerAsync({ inject: [ConfigService], useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }) })],
  controllers: [OperationsController],
  providers: [OperationsService, OperationsGateway],
})
export class OperationsModule {}
