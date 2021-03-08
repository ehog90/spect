import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DisqusPost } from 'src/interfaces/rest/post';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { bufferTime } from 'rxjs/operators';
import { DisqusComment } from 'src/interfaces/shared/comment';
import { LivePostBody } from 'src/interfaces/live/live-post';

@Injectable()
export class CommentDeduperService {
  // #region Properties (4)

  private readonly logBufferTimeMilliseconds = 10_000;
  private readonly logger = new Logger(CommentDeduperService.name);

  public dupeCommentSubject = new Subject<DisqusComment>();
  public newCommentSubject = new Subject<DisqusComment>();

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
  }

  // #endregion Constructors (1)

  // #region Public Methods (3)

  public async addComment(comment: DisqusComment) {
    if (
      await this.redisCacheService.isCommentInCache(comment.comment.disqusId)
    ) {
      this.dupeCommentSubject.next(comment);
    } else {
      await this.redisCacheService.addCommentToCache(comment);
      this.redisCacheService.addThreadToCache(
        comment.thread.threadId,
        comment.forum,
      );
      this.newCommentSubject.next(comment);
    }
    console.log(comment);
  }

  public async addCommentFromLive(livePost: LivePostBody, forumId: string) {
    const comment = DisqusComment.fromLivePost(livePost, forumId);
    await this.addComment(comment);
  }

  public async addCommentFromRest(restPost: DisqusPost) {
    const comment = DisqusComment.fromRestPost(restPost);
    await this.addComment(comment);
  }

  // #endregion Public Methods (3)
}
