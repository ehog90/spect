import { Module } from '@nestjs/common';
import { LiveEventsGateway } from './live-events.gateway.js';

@Module({
  providers: [LiveEventsGateway],
  exports: [LiveEventsGateway],
})
export class LiveEventsModule {}