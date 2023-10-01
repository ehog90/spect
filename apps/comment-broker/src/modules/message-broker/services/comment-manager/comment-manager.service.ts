import {
  DisqusComment,
  DisqusPost,
  DisqusVote,
  LivePostBody,
} from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';

import { ThreadEnricherService } from '../../../enricher/services/thread-enricher/thread-enricher.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { BulkNewCommentsEvent } from '../../events/bulk-new.comments.event';
import { NewCommentEvent } from '../../events/new.comment.event';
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

  public async bulkAddComments(comments: DisqusComment[]) {
    const newComments: DisqusComment[] = [];
    for (const comment of comments) {
      const isInCache = await this.redisCacheService.isCommentInCache(
        comment.commentBody.disqusId,
      );
      if (!isInCache) {
        newComments.push(comment);
        await this.threadEnricherService.enrichCommentWithThreadInfo(comment);
      }
      await this.redisCacheService.addCommentWithThreadToCache(comment);
    }
    this.eventBus.publish(new BulkNewCommentsEvent(newComments));
  }

  // #endregion Public Methods (5)
}
