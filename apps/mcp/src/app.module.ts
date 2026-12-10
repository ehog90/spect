import { SpectKafkaModule } from '@ehog90/spect-kafka';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { McpModule } from '@nestjs/mcp';

import { McpErrorsInterceptor } from './common/errors/mcp-errors';
import { SERVER_INSTRUCTIONS } from './config/instructions';
import { HealthController } from './controllers/health.controller';
import { BackfillModule } from './modules/backfill/backfill.module';
import { CommentsModule } from './modules/comments/comments.module';
import { DatesModule } from './modules/dates/dates.module';
import { ForumsModule } from './modules/forums/forums.module';
import { GeocodingModule } from './modules/geocoding/geocoding.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { ThreadsModule } from './modules/threads/threads.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    McpModule.forRoot({
      name: 'SpectBackend.Mcp',
      version: '1.0.0',
      instructions: SERVER_INSTRUCTIONS,
    }),
    SpectKafkaModule.forRoot({ clientId: 'spect-mcp' }),
    MongoModule,
    ForumsModule,
    CommentsModule,
    ThreadsModule,
    UsersModule,
    DatesModule,
    BackfillModule,
    GeocodingModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: McpErrorsInterceptor }],
})
export class AppModule {}
