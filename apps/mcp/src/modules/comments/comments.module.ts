import { preloadWordLists } from '@ehog90/spect-common';
import { SpectDbModule } from '@ehog90/spect-db';
import { Module, OnApplicationBootstrap } from '@nestjs/common';

import { ActivityTools } from './tools/activity.tools';
import { CommentSearchTools } from './tools/comment-search.tools';
import { CommentTools } from './tools/comment.tools';
import { ImageTools } from './tools/image.tools';
import { PlacesMapTools } from './tools/places-map.tools';
import { MediaThumbnailStore } from './services/media-thumbnail-store.service';
import { RegoringTools } from './tools/regoring.tools';

@Module({
  imports: [SpectDbModule],
  providers: [
    MediaThumbnailStore,
    CommentTools,
    CommentSearchTools,
    RegoringTools,
    ImageTools,
    ActivityTools,
    PlacesMapTools,
  ],
})
export class CommentsModule implements OnApplicationBootstrap {
  onApplicationBootstrap(): void {
    // Read the word lists at startup, so the first word cloud does not pay for it.
    preloadWordLists();
  }
}
