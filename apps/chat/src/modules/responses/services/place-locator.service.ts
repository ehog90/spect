import Anthropic from '@anthropic-ai/sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { ChatOptions } from '../../claude/config/chat-options';
import { dotnetJson } from '../../../common/utils/dotnet-json';
import {
  clamp,
  isObject,
  propertyText,
  tryDouble,
  tryInt32,
} from '../../../common/utils/json-input';
import {
  firstText,
  resultJson,
  SpectMcpTools,
} from '../../mcp/services/spect-mcp-tools.service';
import { ANTHROPIC } from '../../claude/providers/anthropic.provider';
import type { MapMarker } from '../dto/chat-response.dto';
import { EntityResolver, mapParallel } from './entity-resolver.service';
import type { EntitySelection } from '../utils/entity-selection';

export const LOCATE_PLACES_TOOL = 'locate_places';

/** Comments per extraction call; the calls run in parallel. */
const EXTRACTION_BATCH = 40;
const PARALLEL_EXTRACTIONS = 4;
const GEOCODE_BATCH = 10;
const MAX_COMMENTS = 400;

const EXTRACTION_INSTRUCTIONS =
  'You find the geographic places in forum comments. The comments are a JSON array of {id, text}. ' +
  'Return the places where the author of a comment was, is, is going or travelled to, or that the event they describe happened at: ' +
  'a street, square, building, settlement, region or country, and also a monument, sight, bridge, mountain, lake, station, stadium or other well-known place named on its own ("a Lánchídnál", "Hősök tere", "under the Eiffel Tower"). ' +
  'For a well-known place give the city or country from your own knowledge in the query (Lánchíd -> "Lánchíd, Budapest") when the comment does not say. Skip places that only appear as a name of an ' +
  'organisation, a person, a product or a metaphor, and skip anything you are not sure is a place. ' +
  'Reply with JSON only, no other text, in this form: ' +
  '{"places":[{"commentId":"<id of the comment>","query":"<place name with its city or country, for the geocoder>",' +
  '"label":"<short name of the place as the comment writes it>","countryCode":"<ISO 3166-1 alpha-2, lower case, or null>",' +
  '"zoom":<5 country, 8 region, 10 city, 14 district, 17 street or building>,"approximate":<true when it is a vague area or direction>}]}. ' +
  'Use the local or English name of the place in the query (Bécs -> Wien, Dolomitok -> Dolomites) and add the city or country when the comment or ' +
  'its context gives it. A vague direction ("Szaharától délre") is the nearest named region with approximate true. ' +
  'One entry per place and comment; a comment may have several places; a comment with none has no entry. ' +
  'Copy commentId exactly. Never invent a place.';

export type Place = {
  commentId: string;
  query: string;
  label: string;
  countryCode: string | null;
  zoom: number | null;
  approximate: boolean;
};

type Match = {
  lat: number;
  lon: number;
  displayName: string;
  type: string | null;
};
type Geocoded = { place: Place; match: Match | null };

const chunk = <T>(items: T[], size: number): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
};

/** Reads the JSON the extraction returned (fences and text around it are tolerated); bad entries are dropped. */
export const parsePlaces = (text: string): Place[] => {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return [];
  }
  let root: unknown;
  try {
    root = JSON.parse(text.slice(start, end + 1));
  } catch {
    return [];
  }
  const places: Place[] = [];
  if (!isObject(root) || !Array.isArray(root.places)) {
    return places;
  }
  for (const item of root.places) {
    const commentId = propertyText(item, 'commentId');
    const query = propertyText(item, 'query');
    if (
      !isObject(item) ||
      commentId === null ||
      query === null ||
      query.length > 200
    ) {
      continue;
    }
    const zoom = tryInt32(item.zoom);
    const code = propertyText(item, 'countryCode')?.toLowerCase() ?? null;
    places.push({
      commentId,
      query,
      label: propertyText(item, 'label') ?? query,
      countryCode: code !== null && code.length === 2 ? code : null,
      zoom: zoom === null ? null : clamp(zoom, 3, 18),
      approximate: item.approximate === true,
    });
  }
  return places;
};

/** The match of the `index`-th place of a geocode_places result (the order is kept). */
export const readMatch = (result: unknown, index: number): Match | null => {
  if (isObject(result) && Object.hasOwn(result, 'result')) {
    result = result.result;
  }
  if (!Array.isArray(result) || index >= result.length) {
    return null;
  }
  const match: unknown = isObject(result[index])
    ? result[index].match
    : undefined;
  if (!isObject(match)) {
    return null;
  }
  const lat = tryDouble(match.lat);
  const lon = tryDouble(match.lon);
  if (lat === null || lon === null) {
    return null;
  }
  return {
    lat,
    lon,
    displayName: propertyText(match, 'displayName') ?? '',
    type: propertyText(match, 'type'),
  };
};

/** Suggested zoom from the OSM type of a match, when the extraction gave none. */
export const zoomOf = (type: string | null): number => {
  switch (type) {
    case 'country':
      return 5;
    case 'state':
    case 'region':
    case 'county':
      return 8;
    case 'city':
    case 'town':
    case 'municipality':
      return 10;
    case 'village':
    case 'suburb':
    case 'district':
    case 'neighbourhood':
    case 'quarter':
      return 13;
    default:
      return 15;
  }
};

/**
 * Finds the places named in a forum's comments and returns them as structured map markers, without the chat model
 * retyping any ID or coordinate: the comments are read from the MCP server, a separate small model call extracts the
 * places as JSON (`commentId`, query, label), the MCP server geocodes them, and the author of each comment comes from
 * the comment itself. Every marker therefore carries its `commentId` and `userId`.
 */
@Injectable()
export class PlaceLocator {
  private readonly logger = new Logger(PlaceLocator.name);

  constructor(
    @Inject(ANTHROPIC) private readonly anthropic: Anthropic,
    private readonly mcp: SpectMcpTools,
    private readonly entityResolver: EntityResolver,
    private readonly options: ChatOptions,
  ) {}

  /**
   * Runs the tool: reads the comments of the forum named in `input`, extracts and geocodes their places, adds the
   * markers to `selection`, and returns the short result Claude gets.
   */
  async locate(
    input: Record<string, unknown>,
    selection: EntitySelection,
    signal?: AbortSignal,
  ): Promise<{ result: string; isError: boolean }> {
    const forumId =
      typeof input.forumId === 'string' ? input.forumId.trim() : null;
    if (!forumId) {
      return {
        result:
          'forumId is required: use the Disqus forum ID (search_forums finds it from a name).',
        isError: true,
      };
    }
    const lastThread = input.lastThread === true;
    const args: Record<string, unknown> = { forumId, forGeolocation: true };
    const limit = Object.hasOwn(input, 'limit') ? tryInt32(input.limit) : null;
    if (limit !== null) {
      args.limit = clamp(limit, 1, MAX_COMMENTS);
    } else if (lastThread || !Object.hasOwn(input, 'lastHours')) {
      args.limit = 50;
    }
    if (!lastThread && typeof input.lastHours === 'number') {
      args.lastHours = input.lastHours;
    }

    const commentsResult = await this.mcp.call(
      lastThread ? 'get_forum_last_thread_comments' : 'get_forum_comments',
      args,
      signal,
    );
    if (commentsResult.isError === true) {
      return {
        result:
          firstText(commentsResult.content) ??
          'The comments could not be read.',
        isError: true,
      };
    }

    const json = resultJson(commentsResult);
    let comments: { id: string; text: string }[] = [];
    if (isObject(json) && Array.isArray(json.comments)) {
      for (const item of json.comments) {
        const id = propertyText(item, 'id');
        const text = propertyText(item, 'text');
        if (id !== null && text !== null) {
          comments.push({ id, text });
        }
      }
    }
    comments = comments.slice(0, MAX_COMMENTS);
    if (comments.length === 0) {
      return {
        result: dotnetJson({ comments: 0, located: 0 }),
        isError: false,
      };
    }

    const extracted = await this.extract(comments, signal);
    const known = new Set(comments.map((c) => c.id));
    const seen = new Set<string>();
    const places = extracted.filter((place) => {
      const key = `${place.commentId}\u0000${place.query.toLowerCase()}`;
      if (!known.has(place.commentId) || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
    const geocoded = await this.geocode(places, signal);
    const authors = await this.authors(
      [
        ...new Set(
          geocoded
            .filter((g) => g.match !== null)
            .map((g) => g.place.commentId),
        ),
      ],
      signal,
    );

    const markers: MapMarker[] = geocoded
      .filter((g): g is { place: Place; match: Match } => g.match !== null)
      .map((g) => ({
        label: g.place.label,
        lat: g.match.lat,
        lon: g.match.lon,
        address: g.match.displayName,
        commentId: g.place.commentId,
        userId: authors.get(g.place.commentId) ?? null,
        approximate: g.place.approximate,
        zoom: g.place.zoom ?? zoomOf(g.match.type),
      }));
    selection.addMapMarkers(markers);

    const notFound = [
      ...new Set(
        geocoded.filter((g) => g.match === null).map((g) => g.place.query),
      ),
    ];
    return {
      result: dotnetJson({
        comments: comments.length,
        located: markers.length,
        notFound,
      }),
      isError: false,
    };
  }

  private async extract(
    comments: { id: string; text: string }[],
    signal?: AbortSignal,
  ): Promise<Place[]> {
    const batches = chunk(comments, EXTRACTION_BATCH);
    const results = await mapParallel(batches, PARALLEL_EXTRACTIONS, (batch) =>
      this.extractBatch(batch, signal),
    );
    return results.flat();
  }

  private async extractBatch(
    batch: { id: string; text: string }[],
    signal?: AbortSignal,
  ): Promise<Place[]> {
    try {
      const message = await this.anthropic.beta.messages.create(
        {
          model: this.options.placeModel,
          max_tokens: 8000,
          system: EXTRACTION_INSTRUCTIONS,
          messages: [
            {
              role: 'user',
              content: dotnetJson(
                batch.map((c) => ({ id: c.id, text: c.text })),
              ),
            },
          ],
          output_config: { effort: 'low' },
        },
        { signal },
      );
      const text = message.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('');
      return parsePlaces(text);
    } catch (error) {
      if (signal?.aborted || error instanceof Anthropic.APIUserAbortError) {
        throw error;
      }
      this.logger.warn(
        `Could not extract the places of ${batch.length} comments: ${(error as Error).message}`,
      );
      return [];
    }
  }

  private async geocode(
    places: Place[],
    signal?: AbortSignal,
  ): Promise<Geocoded[]> {
    const chunks = chunk(places, GEOCODE_BATCH);
    const results = await mapParallel(chunks, 3, async (part) => {
      const request = {
        places: part.map((place) => ({
          query: place.query,
          commentId: place.commentId,
          countryCodes: place.countryCode,
        })),
      };
      const result = await this.mcp.call('geocode_places', request, signal);
      const matches = result.isError === true ? undefined : resultJson(result);
      return part.map((place, i) => ({ place, match: readMatch(matches, i) }));
    });
    return results.flat();
  }

  private async authors(
    commentIds: string[],
    signal?: AbortSignal,
  ): Promise<Map<string, string>> {
    const authors = new Map<string, string>();
    for (const comment of await this.entityResolver.fetchCommentsByIds(
      commentIds,
      signal,
    )) {
      const body = isObject(comment.commentBody) ? comment.commentBody : null;
      const id = typeof body?.disqusId === 'string' ? body.disqusId : null;
      const author = isObject(body?.author) ? body.author : null;
      const userId = typeof author?.userId === 'string' ? author.userId : null;
      if (id !== null && userId !== null && !authors.has(id)) {
        authors.set(id, userId);
      }
    }
    return authors;
  }
}
