import { Module } from '@nestjs/common';

import { KafkaModule } from '../kafka/kafka.module';
import { OutdatedUsersCheckService } from './services/outdated-users-check/outdated-users-check.service';

@Module({
  imports: [KafkaModule],
  providers: [OutdatedUsersCheckService],
})
export class UserWorkerModule {}
