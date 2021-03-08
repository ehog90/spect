import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DisqusPost } from 'src/interfaces/rest/post';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { bufferTime } from 'rxjs/operators';

@Injectable()
export class CommentDeduperService {
  private readonly logBufferTimeMilliseconds = 10_000;
  private readonly logger = new Logger(CommentDeduperService.name);
  public newCommentSubject = new Subject<DisqusPost>();
  public dupeCommentSubject = new Subject<DisqusPost>();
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

  public async addComment(comment: DisqusPost) {
    if (await this.redisCacheService.isCommentInCache(comment)) {
      this.dupeCommentSubject.next(comment);
    } else {
      await this.redisCacheService.addCommentToCache(comment);
      this.redisCacheService.addThreadToCache(comment.thread);
      this.newCommentSubject.next(comment);
    }
  }
}
