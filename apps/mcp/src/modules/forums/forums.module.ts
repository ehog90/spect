import { Module } from '@nestjs/common';

import { ForumResources } from './resources/forum.resources';
import { ForumRepositoryService } from './services/forum-repository.service';
import { ForumTools } from './tools/forum.tools';

@Module({
  providers: [ForumRepositoryService, ForumTools, ForumResources],
})
export class ForumsModule {}
