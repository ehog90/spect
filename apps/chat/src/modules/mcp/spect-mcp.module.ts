import { Module } from '@nestjs/common';

import { SpectMcpTools } from './services/spect-mcp-tools.service';

/** The MCP client of spect-mcp (MCP_URL). */
@Module({
  providers: [SpectMcpTools],
  exports: [SpectMcpTools],
})
export class SpectMcpModule {}
