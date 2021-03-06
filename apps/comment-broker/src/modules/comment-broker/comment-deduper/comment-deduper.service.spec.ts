import { Test, TestingModule } from '@nestjs/testing';
import { CommentDeduperService } from './comment-deduper.service';

describe('CommentDeduperService', () => {
  let service: CommentDeduperService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CommentDeduperService],
    }).compile();

    service = module.get<CommentDeduperService>(CommentDeduperService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
