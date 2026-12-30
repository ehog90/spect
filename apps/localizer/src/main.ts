import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { LocalizerOptions } from './modules/claude/config/localizer-options';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
  });
  app.enableShutdownHooks();
  const logger = new Logger('Bootstrap');
  const options = app.get(LocalizerOptions, { strict: false });
  logger.log(
    `Claude endpoint ${process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com (default)'}, model ${options.model}, effort ${options.effort}`,
  );
  const port = Number(process.env.PORT ?? 5050);
  await app.listen(
    port,
    process.env.HOST ?? (process.env.PORT ? '0.0.0.0' : 'localhost'),
  );
  logger.log(`Localizer health endpoint on port ${port}`);
}
void bootstrap();
