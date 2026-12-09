import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );
  app.enableShutdownHooks();
  const options = new DocumentBuilder()
    .setTitle('Spect Redis Cache Worker')
    .setVersion('2026-11-07-1')
    .build();
  const document = SwaggerModule.createDocument(app, options);
  app.use('/docs', apiReference({ content: document }));
  await app.listen(6525, '0.0.0.0');
}

bootstrap().catch((error) => {
  console.error('Application failed to start', error);
  process.exit(1);
});
