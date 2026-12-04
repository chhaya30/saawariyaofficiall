import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, type JwtModuleOptions } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [JwtModule.registerAsync({
    inject: [ConfigService],
    useFactory: (config: ConfigService) => {
      const expiresIn = config.get<string>('JWT_EXPIRES_IN') ?? '1d';
      return {
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: expiresIn as NonNullable<JwtModuleOptions['signOptions']>['expiresIn'],
        },
      };
    },
  })],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
