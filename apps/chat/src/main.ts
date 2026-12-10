import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { ChatOptions } from './modules/claude/config/chat-options';

async function bootstrap() {
  // The chat request body is read by the controller, so a bad body is answered as the .NET chat answered it.
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
    bodyParser: false,
  });
  app.enableShutdownHooks();
  const http = app.getHttpAdapter().getInstance() as {
    disable(setting: string): void;
  };
  http.disable('x-powered-by');
  http.disable('etag');

  // The Claude endpoint is the first thing to check when calls fail (for example 405 from a gateway root URL).
  const options = app.get(ChatOptions);
  new Logger('Bootstrap').log(
    `Claude endpoint ${process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com (default)'}, model ${options.model}, ` +
      `max tokens ${options.maxTokens}, effort ${options.effort}`,
  );

  const port = Number(process.env.PORT ?? 5040);
  await app.listen(
    port,
    process.env.HOST ?? (process.env.PORT ? '0.0.0.0' : 'localhost'),
  );
  new Logger('Bootstrap').log(`Chat listening on port ${port}`);
}
void bootstrap();
