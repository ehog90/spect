import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DisqusPost } from 'src/interfaces/rest/post';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { bufferTime } from 'rxjs/operators';
import { DisqusComment } from 'src/interfaces/shared/comment';
import { LivePostBody } from 'src/interfaces/live/live-post';
import { DisqusVote } from 'src/interfaces/shared/vote';
import { seconds } from 'src/utils/time';

@Injectable()
export class CommentManagerService {
  // #region Properties (6)

  private readonly logBufferTimeMilliseconds = seconds(10, 'MS');
  private readonly logger = new Logger(CommentManagerService.name);

  public bulkNewComments = new Subject<DisqusComment[]>();
  public dupeCommentSubject = new Subject<DisqusComment>();
  public newCommentSubject = new Subject<DisqusComment>();
  public votesSubject = new Subject<DisqusVote>();

  // #endregion Properties (6)

  // #region Constructors (1)

  constructor(private redisCacheService: RedisCacheService) {
    this.newCommentSubject
      .pipe(bufferTime(this.logBufferTimeMilliseconds))
      .subscribe((comments) => {
        this.logger.log(`New comments received: ${comments.length}`);
      });

    this.dupeCommentSubject
      .pipe(bufferTime(this.logBufferTimeMilliseconds))
      .subscribe((comments) => {
        this.logger.log(`Duplicated comments received: ${comments.length}`);
      });

    this.newCommentSubject.subscribe((comment) =>
      this.redisCacheService.publishComment(comment),
    );
    this.votesSubject.subscribe((vote) =>
      this.redisCacheService.publishVote(vote),
    );
    this.bulkNewComments.subscribe((comments) =>
      this.redisCacheService.publishBulkComments(comments),
    );
  }

  // #endregion Constructors (1)

  // #region Public Methods (5)

  public async addComment(comment: DisqusComment) {
    const isInCache = await this.redisCacheService.isCommentInCache(
      comment.commentBody.disqusId,
    );
    if (isInCache) {
      this.dupeCommentSubject.next(comment);
    } else {
      await this.redisCacheService.addCommentWithThreadToCache(comment);
      this.newCommentSubject.next(comment);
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
    const isInCache = await this.redisCacheService.isVoteInCache(
      vote.voteId,
    );
    if (!isInCache) {
      await this.redisCacheService.addVoteKeyToCache(vote.voteId);
      this.votesSubject.next(vote);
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
      }
      await this.redisCacheService.addCommentWithThreadToCache(comment);
    }
    this.bulkNewComments.next(newComments);
  }

  // #endregion Public Methods (5)
}
