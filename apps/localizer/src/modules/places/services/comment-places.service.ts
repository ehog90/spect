import { CommentRepositoryService } from '@ehog90/spect-db';
import type { GeocodedPlaceEntity } from '@ehog90/spect-entities';
import { cleanCommentText, GEOCODER, type Geocoder } from '@ehog90/spect-geo';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { LocalizerOptions } from '../../claude/config/localizer-options';
import type { CommentMessage } from '../types/comment-message';
import type { ExtractedPlace } from '../utils/places';
import { GeolocatableForums } from './geolocatable-forums.service';

/** Language of the addresses. */
const LANGUAGE = 'hu';

/** The steps before and after Claude: which comments to analyse, and geocoding and storing their places. */
@Injectable()
export class CommentPlacesService {
  private readonly logger = new Logger(CommentPlacesService.name);

  constructor(
    private readonly forums: GeolocatableForums,
    private readonly comments: CommentRepositoryService,
    @Inject(GEOCODER) private readonly geocoder: Geocoder,
    private readonly options: LocalizerOptions,
  ) {}

  /**
   * The cleaned text of a comment to analyse. Null for a comment of a forum that is not geolocatable, one with no text,
   * and one that already has its places (backfills publish old comments again).
   */
  async toAnalyse(
    comment: CommentMessage | null,
  ): Promise<{ commentId: string; text: string } | null> {
    const commentId = comment?.commentBody?.disqusId;
    if (!commentId || !comment.forumId) {
      return null;
    }
    if (!this.forums.has(comment.forumId)) {
      return null;
    }
    const text = cleanCommentText(comment.commentBody?.message?.raw);
    return text !== null && (await this.isOpen(commentId))
      ? { commentId, text }
      : null;
  }

  /** True when the comment is saved and does not have its places yet. */
  isOpen(commentId: string): Promise<boolean> {
    return this.comments.isWithoutGeo(commentId);
  }

  /** Geocodes the places and stores them on the comment. Stores nothing when the geocoder is unavailable: it throws. */
  async store(commentId: string, extracted: ExtractedPlace[]): Promise<void> {
    const places = await Promise.all(
      extracted.map(async (place) => ({
        ...place,
        geocoded: await this.geocode(place),
      })),
    );
    await this.comments.setCommentGeo(commentId, {
      at: new Date(),
      model: this.options.model,
      places,
    });
    if (places.length > 0) {
      const located = places.filter((place) => place.geocoded).length;
      this.logger.log(
        `📍 Comment ${commentId}: ${places.length} place(s), ${located} located`,
      );
    }
  }

  /** The best match; null when not found. */
  private async geocode(
    place: ExtractedPlace,
  ): Promise<GeocodedPlaceEntity | null> {
    const [match] = await this.geocoder.search(
      place.query,
      place.countryCode,
      LANGUAGE,
      1,
    );
    return match
      ? {
          lat: match.lat,
          lon: match.lon,
          address: match.displayName,
          type: match.type,
        }
      : null;
  }
}
