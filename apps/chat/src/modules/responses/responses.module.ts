import { Module } from '@nestjs/common';

import { ClaudeModule } from '../claude/claude.module';
import { SpectMcpModule } from '../mcp/spect-mcp.module';
import { EntityResolver } from './services/entity-resolver.service';

/** The users, comments and threads shown with an answer. */
@Module({
  imports: [ClaudeModule, SpectMcpModule],
  providers: [EntityResolver],
  exports: [EntityResolver],
})
export class ResponsesModule {}
