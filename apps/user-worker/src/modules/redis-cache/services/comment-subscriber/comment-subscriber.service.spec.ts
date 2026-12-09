import { EventBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';

import { KafkaService } from '../../../kafka/services/kafka/kafka.service';
import { CommentSubscriberService } from './comment-subscriber.service';

describe('CommentSubscriberService', () => {
  let service: CommentSubscriberService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentSubscriberService,
        { provide: EventBus, useValue: {} },
        { provide: KafkaService, useValue: {} },
      ],
    }).compile();

    service = module.get<CommentSubscriberService>(CommentSubscriberService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
