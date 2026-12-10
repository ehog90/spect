import { KafkaClientService, parseJsonMessage } from '@ehog90/spect-kafka';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';

import { UserManagerService } from '../user-manager/user-manager.service';

const OUTDATED_USERS_TOPIC = 'check_outdated_users';

type CheckOutdatedUsersMessage = {
  hours: number;
  requestedAt: string;
};

@Injectable()
export class OutdatedUsersConsumerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OutdatedUsersConsumerService.name);

  constructor(
    private readonly userManager: UserManagerService,
    private readonly kafkaClient: KafkaClientService,
  ) {}

  // Not awaited: the consumer connects in the background and retries until Kafka is reachable.
  public onApplicationBootstrap(): void {
    this.logger.log(
      `🔌 Initializing outdated users consumer on topic: ${OUTDATED_USERS_TOPIC}`,
    );
    void this.kafkaClient
      .createConsumer({
        groupId: this.kafkaClient.groupId('outdated-users'),
        topics: [OUTDATED_USERS_TOPIC],
        eachMessage: ({ message }) => {
          const payload = parseJsonMessage<CheckOutdatedUsersMessage>(message);
          if (!payload) return;
          this.logger.log(
            `📬 Received check command (hours=${payload.hours}, requestedAt=${payload.requestedAt})`,
          );
          void this.userManager.startOutdatedUsersCheck(payload.hours);
        },
      })
      .start()
      .then(() => this.logger.log(`✅ Outdated users consumer ready`));
  }
}
