import { Module, OnApplicationBootstrap } from '@nestjs/common';

import { ActivityTools } from './tools/activity.tools';
import { CommentRepositoryService } from './services/comment-repository.service';
import { CommentSearchTools } from './tools/comment-search.tools';
import { CommentTools } from './tools/comment.tools';
import { ImageTools } from './tools/image.tools';
import { MediaThumbnailStore } from './services/media-thumbnail-store.service';
import { RegoringTools } from './tools/regoring.tools';
import { preloadWordLists } from './utils/word-cloud';

@Module({
  providers: [
    CommentRepositoryService,
    MediaThumbnailStore,
    CommentTools,
    CommentSearchTools,
    RegoringTools,
    ImageTools,
    ActivityTools,
  ],
  exports: [CommentRepositoryService],
})
export class CommentsModule implements OnApplicationBootstrap {
  onApplicationBootstrap(): void {
    // Read the word lists at startup, so the first word cloud does not pay for it.
    preloadWordLists();
  }
}
