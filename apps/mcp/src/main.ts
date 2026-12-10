import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
  });
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 5030);
  await app.listen(
    port,
    process.env.HOST ?? (process.env.PORT ? '0.0.0.0' : 'localhost'),
  );
  new Logger('Bootstrap').log(`MCP server listening on port ${port} (/mcp)`);
}
void bootstrap();
