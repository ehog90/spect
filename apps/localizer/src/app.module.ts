import { SpectKafkaModule } from '@ehog90/spect-kafka';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';

import { HealthController } from './controllers/health.controller';
import { PlacesModule } from './modules/places/places.module';

const host = process.env.MONGO_HOST ?? 'localhost';
const port = process.env.MONGO_PORT ?? '27017';

@Module({
  imports: [
    SpectKafkaModule.forRoot({ clientId: 'spect-localizer' }),
    MongooseModule.forRoot(`mongodb://${host}:${port}/disqus-finder-dotnet`, {
      // The collections and their indexes belong to other services.
      autoIndex: false,
      autoCreate: false,
      appName: 'spect-localizer',
      maxPoolSize: 5,
      maxIdleTimeMS: 60_000,
      serverSelectionTimeoutMS: 5_000,
    }),
    ScheduleModule.forRoot(),
    PlacesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
