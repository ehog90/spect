import { Test, TestingModule } from '@nestjs/testing';

import { ThreadEnricherService } from './thread-enricher.service';

describe('ThreadEnricherService', () => {
  let service: ThreadEnricherService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ThreadEnricherService],
    }).compile();

    service = module.get<ThreadEnricherService>(ThreadEnricherService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
