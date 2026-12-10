import { KafkaClientService } from '@ehog90/spect-kafka';
import { EventBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';

import { CommentSubscriberService } from './comment-subscriber.service';

describe('CommentSubscriberService', () => {
  let service: CommentSubscriberService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentSubscriberService,
        { provide: EventBus, useValue: {} },
        { provide: KafkaClientService, useValue: {} },
      ],
    }).compile();

    service = module.get<CommentSubscriberService>(CommentSubscriberService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
