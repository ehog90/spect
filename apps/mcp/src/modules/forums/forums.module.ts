import { SpectDbModule } from '@ehog90/spect-db';
import { Module } from '@nestjs/common';

import { ForumResources } from './resources/forum.resources';
import { ForumTools } from './tools/forum.tools';

@Module({
  imports: [SpectDbModule],
  providers: [ForumTools, ForumResources],
})
export class ForumsModule {}
