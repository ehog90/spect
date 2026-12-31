import { AI_PIPELINE_STEPS } from '@ehog90/spect-entities';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { ClaudeOptions } from './modules/claude/config/claude-options';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
  });
  app.enableShutdownHooks();
  const logger = new Logger('Bootstrap');
  const options = app.get(ClaudeOptions, { strict: false });
  logger.log(
    `Claude endpoint ${process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com (default)'}, ` +
      `${options.batchProcessing ? 'batch' : 'direct'} processing`,
  );
  for (const step of AI_PIPELINE_STEPS) {
    const { model, effort } = options.step(step);
    logger.log(`Step ${step}: model ${model}, effort ${effort}`);
  }
  const port = Number(process.env.PORT ?? 5050);
  await app.listen(
    port,
    process.env.HOST ?? (process.env.PORT ? '0.0.0.0' : 'localhost'),
  );
  logger.log(`AI pipeline health endpoint on port ${port}`);
}
void bootstrap();
