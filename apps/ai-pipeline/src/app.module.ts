import { SpectKafkaModule } from '@ehog90/spect-kafka';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';

import { HealthController } from './controllers/health.controller';
import { PipelineModule } from './modules/pipeline/pipeline.module';

const host = process.env.MONGO_HOST ?? 'localhost';
const port = process.env.MONGO_PORT ?? '27017';

@Module({
  imports: [
    SpectKafkaModule.forRoot({ clientId: 'spect-ai-pipeline' }),
    MongooseModule.forRoot(`mongodb://${host}:${port}/disqus-finder-dotnet`, {
      // The collections and their indexes belong to other services.
      autoIndex: false,
      autoCreate: false,
      appName: 'spect-ai-pipeline',
      maxPoolSize: 5,
      maxIdleTimeMS: 60_000,
      serverSelectionTimeoutMS: 5_000,
    }),
    ScheduleModule.forRoot(),
    PipelineModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
