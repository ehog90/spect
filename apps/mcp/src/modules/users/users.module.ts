import { Module } from '@nestjs/common';

import { DisqusBlockTools } from './tools/disqus-block.tools';
import { UserResources } from './resources/user.resources';
import { UserTools } from './tools/user.tools';
import { UserWorkerClient } from './services/user-worker-client.service';

/** The user tools, the user resource and prompt, and the Disqus block tools. */
@Module({
  providers: [UserWorkerClient, UserTools, DisqusBlockTools, UserResources],
})
export class UsersModule {}
