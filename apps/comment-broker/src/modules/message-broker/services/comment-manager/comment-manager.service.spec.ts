import { DisqusComment } from '@ehog90/spect-entities';
import { EventBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ThreadEnricherService } from '../../../enricher/services/thread-enricher/thread-enricher.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { NewCommentEvent } from '../../events/new.comment.event';
import { NewThreadEvent } from '../../events/new.thread.event';
import { CommentManagerService } from './comment-manager.service';

const makeComment = (disqusId: string, threadId: string) =>
  ({
    commentBody: { disqusId },
    threadBody: { threadId },
    forumId: 'forum',
  }) as unknown as DisqusComment;

describe('CommentManagerService', () => {
  let service: CommentManagerService;
  const redisCacheService = {
    getCommentIdsInCache: vi.fn(),
    addCommentWithThreadToCache: vi.fn(),
  };
  const threadEnricherService = {
    enrichCommentWithThreadInfo: vi.fn(),
    warmThreadInfo: vi.fn(),
  };
  const eventBus = { publish: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    redisCacheService.getCommentIdsInCache.mockResolvedValue(
      new Set(['cached']),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentManagerService,
        { provide: RedisCacheService, useValue: redisCacheService },
        { provide: ThreadEnricherService, useValue: threadEnricherService },
        { provide: EventBus, useValue: eventBus },
      ],
    }).compile();

    service = module.get<CommentManagerService>(CommentManagerService);
  });

  describe('bulkAddComments', () => {
    it('reads the cache once and only enriches and announces new comments', async () => {
      await service.bulkAddComments([
        makeComment('new-1', 'thread-1'),
        makeComment('cached', 'thread-cached'),
        makeComment('new-1', 'thread-1'),
        makeComment('new-2', 'thread-2'),
      ]);

      expect(redisCacheService.getCommentIdsInCache).toHaveBeenCalledTimes(1);
      expect(redisCacheService.getCommentIdsInCache).toHaveBeenCalledWith([
        'new-1',
        'cached',
        'new-1',
        'new-2',
      ]);

      const enrichedIds =
        threadEnricherService.enrichCommentWithThreadInfo.mock.calls.map(
          ([comment]) => comment.commentBody.disqusId,
        );
      expect(enrichedIds).toEqual(['new-1', 'new-2']);

      const newCommentEvents = eventBus.publish.mock.calls
        .map(([event]) => event)
        .filter((event) => event instanceof NewCommentEvent);
      expect(newCommentEvents).toHaveLength(2);

      expect(
        redisCacheService.addCommentWithThreadToCache,
      ).toHaveBeenCalledTimes(4);
      const threadEvents = eventBus.publish.mock.calls
        .map(([event]) => event)
        .filter((event) => event instanceof NewThreadEvent);
      expect(threadEvents).toHaveLength(4);
    });

    it('warms thread info only for threads of new comments', async () => {
      await service.bulkAddComments([
        makeComment('new-1', 'thread-1'),
        makeComment('cached', 'thread-cached'),
        makeComment('new-2', 'thread-2'),
      ]);

      const warmed: string[] =
        threadEnricherService.warmThreadInfo.mock.calls[0][0];
      expect(new Set(warmed)).toEqual(new Set(['thread-1', 'thread-2']));
      expect(
        threadEnricherService.warmThreadInfo.mock.invocationCallOrder[0],
      ).toBeLessThan(
        threadEnricherService.enrichCommentWithThreadInfo.mock
          .invocationCallOrder[0],
      );
    });
  });
});
