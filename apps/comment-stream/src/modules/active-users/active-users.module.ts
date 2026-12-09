import { Module } from '@nestjs/common';
import { ActiveUsersStore, parseWindowMinutes } from './active-users.store.js';
import { RecentActiveUsersService } from './recent-active-users.service.js';

@Module({
  providers: [
    {
      provide: ActiveUsersStore,
      useFactory: () =>
        new ActiveUsersStore(
          parseWindowMinutes(process.env.RECENT_ACTIVE_USERS_MINUTES),
        ),
    },
    RecentActiveUsersService,
  ],
})
export class ActiveUsersModule {}
