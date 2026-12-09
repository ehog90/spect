import { Module } from '@nestjs/common';

import { ClaudeModule } from '../claude/claude.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { SpectMcpModule } from '../mcp/spect-mcp.module';
import { ResponsesModule } from '../responses/responses.module';
import { ChatController } from './controllers/chat.controller';
import { ChatService } from './services/chat.service';

/** POST /api/chat and the conversation, prompt and mention endpoints. */
@Module({
  imports: [ClaudeModule, SpectMcpModule, ConversationsModule, ResponsesModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
