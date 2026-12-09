import { Module } from '@nestjs/common';

import { ForumTools } from './forum.tools';

@Module({
  providers: [ForumTools],
})
export class ForumsModule {}
