import { Test, TestingModule } from '@nestjs/testing';

import { CommentManagerService } from './comment-manager.service';

describe('CommentDeduperService', () => {
  let service: CommentManagerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CommentManagerService],
    }).compile();

    service = module.get<CommentManagerService>(CommentManagerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
