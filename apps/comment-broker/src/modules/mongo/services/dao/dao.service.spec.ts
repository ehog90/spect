import { Comment, Thread, WatchedForum } from '@ehog90/spect-entities/mongo';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { DaoService } from './dao.service';

describe('DaoService', () => {
  let service: DaoService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DaoService,
        { provide: getModelToken(WatchedForum.name), useValue: {} },
        { provide: getModelToken(Comment.name), useValue: {} },
        { provide: getModelToken(Thread.name), useValue: {} },
      ],
    }).compile();

    service = module.get<DaoService>(DaoService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
