import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

const readInt = (name: string, fallback: number, min: number): number => {
  const value = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(value) && value >= min ? value : fallback;
};

const host = process.env.MONGO_HOST ?? 'localhost';
const port = process.env.MONGO_PORT ?? '27017';

/**
 * The same MongoDB as the other services (MONGO_HOST / MONGO_PORT / MONGO_*_POOL_*), read only. The models and their
 * queries are in SpectDbModule (@ehog90/spect-db).
 */
@Global()
@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${host}:${port}/disqus-finder-dotnet`, {
      // The indexes belong to the services that write the collections.
      autoIndex: false,
      autoCreate: false,
      maxPoolSize: readInt('MONGO_MAX_POOL_SIZE', 20, 1),
      minPoolSize: readInt('MONGO_MIN_POOL_SIZE', 0, 0),
      maxConnecting: readInt('MONGO_MAX_CONNECTING', 2, 1),
      maxIdleTimeMS: readInt('MONGO_MAX_IDLE_SECONDS', 60, 1) * 1000,
      serverSelectionTimeoutMS: 5000,
    }),
  ],
  exports: [MongooseModule],
})
export class MongoModule {}
