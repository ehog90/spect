import { Module } from '@nestjs/common';

import { ChatOptions } from './config/chat-options';
import { anthropicProvider } from './providers/anthropic.provider';

/** The Claude client and the CHAT_* settings. */
@Module({
  providers: [anthropicProvider, ChatOptions],
  exports: [anthropicProvider, ChatOptions],
})
export class ClaudeModule {}
