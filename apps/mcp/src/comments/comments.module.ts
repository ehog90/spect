import { Module, OnApplicationBootstrap } from '@nestjs/common';

import { ActivityTools } from './activity.tools';
import { CommentDao } from './comment.dao';
import { CommentSearchTools } from './comment-search.tools';
import { CommentTools } from './comment.tools';
import { ImageTools } from './image.tools';
import { MediaThumbnailStore } from './media-thumbnail.store';
import { RegoringTools } from './regoring.tools';
import { preloadWordLists } from './word-cloud';

@Module({
  providers: [
    CommentDao,
    MediaThumbnailStore,
    CommentTools,
    CommentSearchTools,
    RegoringTools,
    ImageTools,
    ActivityTools,
  ],
  exports: [CommentDao],
})
export class CommentsModule implements OnApplicationBootstrap {
  onApplicationBootstrap(): void {
    // Read the word lists at startup, so the first word cloud does not pay for it.
    preloadWordLists();
  }
}
