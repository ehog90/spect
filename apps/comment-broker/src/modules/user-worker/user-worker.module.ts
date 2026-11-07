import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { OutdatedUsersCheckService } from './services/outdated-users-check/outdated-users-check.service';

@Module({
  imports: [HttpModule],
  providers: [OutdatedUsersCheckService],
})
export class UserWorkerModule {}
