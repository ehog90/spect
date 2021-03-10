import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DisqusPost } from 'src/interfaces/rest/post';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { bufferTime } from 'rxjs/operators';
import { DisqusComment } from 'src/interfaces/shared/comment';
import { LivePostBody } from 'src/interfaces/live/live-post';
import { DisqusVote } from 'src/interfaces/shared/vote';

@Injectable()
export class CommentManagerService {
  // #region Properties (4)

  private readonly logBufferTimeMilliseconds = 10_000;
  private readonly logger = new Logger(CommentManagerService.name);

  public dupeCommentSubject = new Subject<DisqusComment>();
  public newCommentSubject = new Subject<DisqusComment>();
  public bulkNewComments = new Subject<DisqusComment[]>();
  public votesSubject = new Subject<DisqusVote>();

  // #endregion Properties (4)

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

  // #region Public Methods (3)

  public async bulkAddComments(comments: DisqusComment[]) {
    const newComments: DisqusComment[] = [];
    for (const comment of comments) {
      if (
        !(await this.redisCacheService.isCommentInCache(
          comment.commentBody.disqusId,
        ))
      ) {
        newComments.push(comment);
      } else {
        await this.redisCacheService.addThreadToCache(
          comment.threadBody.threadId,
          comment.forumId,
        );
        await this.redisCacheService.addCommentToCache(comment);
      }
    }
    this.bulkNewComments.next(newComments);
  }

  public async addComment(comment: DisqusComment) {
    if (
      await this.redisCacheService.isCommentInCache(
        comment.commentBody.disqusId,
      )
    ) {
      this.dupeCommentSubject.next(comment);
    } else {
      await this.redisCacheService.addCommentToCache(comment);
      this.redisCacheService.addThreadToCache(
        comment.threadBody.threadId,
        comment.forumId,
      );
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

  public addVote(vote: DisqusVote) {
    this.votesSubject.next(vote);
  }

  // #endregion Public Methods (3)
}
