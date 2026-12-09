import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { McpModule } from '@nestjs/mcp';

import { CommentsModule } from './comments/comments.module';
import { McpErrorsInterceptor } from './common/mcp-errors';
import { ForumsModule } from './forums/forums.module';
import { HealthController } from './health.controller';
import { SERVER_INSTRUCTIONS } from './instructions';
import { MongoModule } from './mongo/mongo.module';
import { ThreadsModule } from './threads/threads.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    McpModule.forRoot({
      name: 'SpectBackend.Mcp',
      version: '1.0.0',
      instructions: SERVER_INSTRUCTIONS,
    }),
    MongoModule,
    ForumsModule,
    CommentsModule,
    ThreadsModule,
    UsersModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: McpErrorsInterceptor }],
})
export class AppModule {}
