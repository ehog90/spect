import { Module } from '@nestjs/common';

import { ClaudeModule } from '../claude/claude.module';
import { SpectMcpModule } from '../mcp/spect-mcp.module';
import { EntityResolver } from './services/entity-resolver.service';
import { PlaceLocator } from './services/place-locator.service';

/** The users, comments and threads shown with an answer, and the places of the maps. */
@Module({
  imports: [ClaudeModule, SpectMcpModule],
  providers: [EntityResolver, PlaceLocator],
  exports: [EntityResolver, PlaceLocator],
})
export class ResponsesModule {}
