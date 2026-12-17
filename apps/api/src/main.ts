import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  if (process.env.NODE_ENV === 'production') {
    const secret = process.env.JWT_SECRET ?? '';
    const origins = (process.env.STOREFRONT_URL ?? '').split(',').map(value => value.trim()).filter(Boolean);
    if (secret.length < 32 || secret.includes('replace-with-a-long-random-secret')) throw new Error('Production requires a unique JWT_SECRET of at least 32 characters.');
    if (!origins.length || origins.some(origin => origin.includes('localhost'))) throw new Error('Production requires explicit non-localhost STOREFRONT_URL origins.');
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  app.set('trust proxy', 1);
  app.enableShutdownHooks();
  app.setGlobalPrefix('api/v1');
  const configuredOrigins = (process.env.STOREFRONT_URL ?? 'http://localhost:3000')
    .split(',').map((origin) => origin.trim()).filter(Boolean);
  const allowedOrigins = process.env.NODE_ENV === 'production'
    ? configuredOrigins
    : [...new Set([...configuredOrigins, 'http://localhost:3000', 'http://localhost:3001'])];
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allowedOrigin?: boolean | string | RegExp | Array<string | RegExp>) => void,
    ) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed by Saawariya CORS policy'), false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`Saawariya API listening on http://localhost:${port}/api/v1`);
}
void bootstrap();
