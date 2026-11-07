import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const options = new DocumentBuilder()
    .setTitle('Spect Redis Cache Worker')
    .setVersion('2026-11-07-1')
    .build();
  const document = SwaggerModule.createDocument(app, options);
  SwaggerModule.setup('docs', app, document);
  await app.listen(6525);
}

bootstrap().catch((error) => {
  console.error('Application failed to start', error);
  process.exit(1);
});
