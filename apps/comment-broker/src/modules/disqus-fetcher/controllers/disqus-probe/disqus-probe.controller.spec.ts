import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { DisqusFetcherService } from '../../services/disqus-fetcher/disqus-fetcher.service';
import { DisqusProbeController } from './disqus-probe.controller';

describe('DisqusProbeController', () => {
  let controller: DisqusProbeController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DisqusProbeController],
      providers: [{ provide: DisqusFetcherService, useValue: {} }],
    }).compile();

    controller = module.get<DisqusProbeController>(DisqusProbeController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
