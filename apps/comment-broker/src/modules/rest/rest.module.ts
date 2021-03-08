import { Module } from '@nestjs/common';
import { SchedulerModule } from '../scheduler/scheduler.module';
import { StatusController } from './controllers/status/status.controller';

@Module({
  controllers: [StatusController],
  imports: [SchedulerModule],
})
export class RestModule {}
