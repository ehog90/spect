import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const options = new DocumentBuilder()
    .setTitle('Spect Comment Broker')
    .setDescription('API for brokering comments between Disqus and Spect')
    .setVersion('1.0')
    .addTag('Comment', 'Comment scheduling and backfill operations')
    .addTag('Redis', 'Redis cache management')
    .addTag('Disqus Probe', 'Disqus connectivity probing')
    .addServer('http://localhost:6700', 'Local')
    .build();
  const document = SwaggerModule.createDocument(app, options);
  app.use(
    '/docs',
    apiReference({
      spec: { content: document },
    }),
  );
  await app.listen(6700);
}
bootstrap();
