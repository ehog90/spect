import { DynamicModule, Global, Module } from '@nestjs/common';

import { KafkaClientService } from './services/kafka-client.service';
import { SPECT_KAFKA_OPTIONS, type SpectKafkaOptions } from './types/options';

/** Registers the app-wide KafkaClientService. Import it once, in the root module. */
@Global()
@Module({})
export class SpectKafkaModule {
  public static forRoot(options: SpectKafkaOptions): DynamicModule {
    return {
      module: SpectKafkaModule,
      providers: [
        { provide: SPECT_KAFKA_OPTIONS, useValue: options },
        KafkaClientService,
      ],
      exports: [KafkaClientService],
    };
  }
}
