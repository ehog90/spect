import { CommentRepositoryService } from '@ehog90/spect-db';
import type {
  CommentPlaceEntity,
  GeocodedPlaceEntity,
} from '@ehog90/spect-entities';
import { GEOCODER, type Geocoder } from '@ehog90/spect-geo';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { ClaudeOptions } from '../../../claude/config/claude-options';
import type { PipelineStep } from '../../../pipeline/types/pipeline-step';
import { type ExtractedPlace, parsePlaces } from '../utils/places';

/** Language of the addresses. */
const LANGUAGE = 'hu';

/**
 * The geolocation step: Claude lists the places named in the comment (`prompts/geolocation.md`), the geocoder finds
 * them, and both go into the comment's `geo` field. A comment without a place gets an empty list.
 */
@Injectable()
export class GeolocationStep implements PipelineStep<ExtractedPlace[]> {
  readonly name = 'geolocation';
  private readonly logger = new Logger(GeolocationStep.name);

  constructor(
    private readonly comments: CommentRepositoryService,
    @Inject(GEOCODER) private readonly geocoder: Geocoder,
    private readonly options: ClaudeOptions,
  ) {}

  isPending(commentId: string): Promise<boolean> {
    return this.comments.isWithoutGeo(commentId);
  }

  parse(answer: string): ExtractedPlace[] | null {
    return parsePlaces(answer);
  }

  empty(): ExtractedPlace[] {
    return [];
  }

  /** Geocodes the places and stores them on the comment. Stores nothing when the geocoder is unavailable: it throws. */
  async store(commentId: string, extracted: ExtractedPlace[]): Promise<void> {
    const places: CommentPlaceEntity[] = await Promise.all(
      extracted.map(async (place) => ({
        ...place,
        geocoded: await this.geocode(place),
      })),
    );
    await this.comments.setCommentGeo(commentId, {
      at: new Date(),
      model: this.options.step(this.name).model,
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
