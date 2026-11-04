import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BackfillService } from '../../services/backfill/backfill.service';
import { BackfillController } from './backfill.controller';

describe('BackfillController', () => {
  let controller: BackfillController;
  const backfillService = {
    start: vi.fn().mockReturnValue({ backfillId: 'id' }),
    getStatus: vi.fn().mockReturnValue({ running: false, progress: null }),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BackfillController],
      providers: [{ provide: BackfillService, useValue: backfillService }],
    }).compile();

    controller = module.get<BackfillController>(BackfillController);
  });

  it('starts a backfill with the numeric hours without waiting for it', () => {
    const result = controller.backfillForHours('24' as unknown as number);

    expect(backfillService.start).toHaveBeenCalledWith(24);
    expect(result).toEqual({ backfillId: 'id' });
  });

  it('returns the current status', () => {
    expect(controller.getStatus()).toEqual({ running: false, progress: null });
  });
});
