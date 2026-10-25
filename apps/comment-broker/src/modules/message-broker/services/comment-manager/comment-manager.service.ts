import {
  DisqusComment,
  DisqusPost,
  DisqusVote,
  LivePostBody,
  LiveTypingBody,
} from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';

import { ThreadEnricherService } from '../../../enricher/services/thread-enricher/thread-enricher.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { NewCommentEvent } from '../../events/new.comment.event';
import { NewThreadEvent } from '../../events/new.thread.event';
import { TypingEvent } from '../../events/typing.event';
import { VoteEvent } from '../../events/vote.event';

@Injectable()
export class CommentManagerService {
  // #region Constructors (1)

  constructor(
    private readonly redisCacheService: RedisCacheService,
    private readonly eventBus: EventBus,
    private readonly threadEnricherService: ThreadEnricherService,
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (5)

  public async addComment(comment: DisqusComment) {
    const isInCache = await this.redisCacheService.isCommentInCache(
      comment.commentBody.disqusId,
    );
    if (!isInCache) {
      await this.redisCacheService.addCommentWithThreadToCache(comment);
      await this.threadEnricherService.enrichCommentWithThreadInfo(comment);
      this.eventBus.publish(new NewCommentEvent(comment));
      this.eventBus.publish(
        new NewThreadEvent(
          comment.threadBody.threadId,
          comment.forumId,
          comment.threadBody.created,
        ),
      );
    }
  }

  public async addCommentFromLive(livePost: LivePostBody, forumId: string) {
    const comment = DisqusComment.fromLivePost(livePost, forumId);
    await this.addComment(comment);
  }

  public async addCommentFromRest(restPost: DisqusPost) {
    const comment = DisqusComment.fromRestPost(restPost);
    await this.addComment(comment);
  }

  public async addVote(vote: DisqusVote) {
    const isInCache = await this.redisCacheService.isVoteInCache(vote.voteId);
    if (!isInCache) {
      await this.redisCacheService.addVoteKeyToCache(vote.voteId);
      this.eventBus.publish(new VoteEvent(vote));
    }
  }

  public addTyping(typing: LiveTypingBody, forumId: string) {
    this.eventBus.publish(new TypingEvent(typing, forumId));
  }

  public async bulkAddComments(comments: DisqusComment[]) {
    const cachedIds = await this.redisCacheService.getCommentIdsInCache(
      comments.map((comment) => comment.commentBody.disqusId),
    );
    const seenIds = new Set<string>();
    const newCommentIds = new Set<string>();
    for (const comment of comments) {
      const commentId = comment.commentBody.disqusId;
      if (!cachedIds.has(commentId) && !seenIds.has(commentId)) {
        newCommentIds.add(commentId);
      }
      seenIds.add(commentId);
    }
    const newComments = comments.filter((comment) =>
      newCommentIds.has(comment.commentBody.disqusId),
    );
    await this.threadEnricherService.warmThreadInfo(
      newComments.map((comment) => comment.threadBody?.threadId),
    );

    const addedIds = new Set<string>();
    for (const comment of comments) {
      const commentId = comment.commentBody.disqusId;
      if (newCommentIds.has(commentId) && !addedIds.has(commentId)) {
        addedIds.add(commentId);
        await this.threadEnricherService.enrichCommentWithThreadInfo(comment);
        this.eventBus.publish(new NewCommentEvent(comment));
      }
      await this.redisCacheService.addCommentWithThreadToCache(comment);
      this.eventBus.publish(
        new NewThreadEvent(
          comment.threadBody.threadId,
          comment.forumId,
          comment.threadBody.created,
        ),
      );
    }
  }

  // #endregion Public Methods (5)
}
