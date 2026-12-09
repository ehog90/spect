import { Module } from '@nestjs/common';

import { ForumResources } from './forum.resources';
import { ForumTools } from './forum.tools';

@Module({
  providers: [ForumTools, ForumResources],
})
export class ForumsModule {}
