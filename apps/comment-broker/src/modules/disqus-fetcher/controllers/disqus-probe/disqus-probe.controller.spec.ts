import { Test, TestingModule } from '@nestjs/testing';

import { DisqusProbeController } from './disqus-probe.controller';

describe('DisqusProbeController', () => {
  let controller: DisqusProbeController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DisqusProbeController],
    }).compile();

    controller = module.get<DisqusProbeController>(DisqusProbeController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
