import { SpectDbModule } from '@ehog90/spect-db';
import { SpectGeoModule } from '@ehog90/spect-geo';
import { Module } from '@nestjs/common';

import { ClaudeModule } from '../claude/claude.module';
import { BatchResultsConsumer } from './services/batch-results-consumer.service';
import { BatchSubmitter } from './services/batch-submitter.service';
import { CommentConsumer } from './services/comment-consumer.service';
import { CommentPlacesService } from './services/comment-places.service';
import { GeolocatableForums } from './services/geolocatable-forums.service';
import { PlaceExtractor } from './services/place-extractor.service';

/** Finds the places of the live comments and stores them on the comments. */
@Module({
  imports: [ClaudeModule, SpectDbModule, SpectGeoModule],
  providers: [
    BatchResultsConsumer,
    BatchSubmitter,
    CommentConsumer,
    CommentPlacesService,
    GeolocatableForums,
    PlaceExtractor,
  ],
})
export class PlacesModule {}
