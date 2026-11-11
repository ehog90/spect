import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { KafkaService } from '../../../kafka/services/kafka/kafka.service';
import { UserManagerService } from '../user-manager/user-manager.service';

const OUTDATED_USERS_TOPIC = 'check_outdated_users';

type CheckOutdatedUsersMessage = {
  hours: number;
  requestedAt: string;
};

@Injectable()
export class OutdatedUsersConsumerService implements OnModuleInit {
  private readonly logger = new Logger(OutdatedUsersConsumerService.name);

  constructor(
    private readonly userManager: UserManagerService,
    private readonly kafka: KafkaService,
  ) {}

  public async onModuleInit(): Promise<void> {
    this.logger.log(
      `🔌 Initializing outdated users consumer on topic: ${OUTDATED_USERS_TOPIC}`,
    );
    await this.kafka.startConsumer<CheckOutdatedUsersMessage>({
      topic: OUTDATED_USERS_TOPIC,
      groupIdSuffix: 'outdated-users',
      onMessage: (payload) => {
        this.logger.log(
          `📬 Received check command (hours=${payload.hours}, requestedAt=${payload.requestedAt})`,
        );
        void this.userManager.startOutdatedUsersCheck(payload.hours);
      },
    });
    this.logger.log(`✅ Outdated users consumer ready`);
  }
}
