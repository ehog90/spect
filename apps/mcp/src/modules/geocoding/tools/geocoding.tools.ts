import { Inject, Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { listOf, listResult } from '../../../common/utils/mcp-schema';
import type { GeocodeResult, Geocoder } from '../geocoders/geocoder';

export const GEOCODER = Symbol('GEOCODER');

const MAX_BATCH = 10;

const GeocodeResultSchema = z.object({
  displayName: z.string(),
  lat: z.number(),
  lon: z.number(),
  type: z.string().nullable(),
});

const PlaceQuery = z
  .object({
    query: z
      .string()
      .describe(
        'Place name or address with the city or country, for example "Bakács tér, Budapest".',
      ),
    commentId: z
      .string()
      .describe(
        'Disqus comment ID (DisqusId) of the comment that names the place. Always required.',
      ),
    countryCodes: z
      .string()
      .nullable()
      .default(null)
      .describe(
        'Comma-separated ISO 3166-1 alpha-2 country codes to restrict the search to, for example hu. Omit when not known.',
      ),
  })
  .describe('A place to look up.');

type PlaceQuery = z.infer<typeof PlaceQuery>;

const PlaceMatch = z
  .object({
    query: z.string().describe('The query, as sent.'),
    commentId: z.string().describe('commentId of the query, echoed.'),
    match: GeocodeResultSchema.nullable().describe(
      'The best match; null when the place was not found (retry it under its local or English name).',
    ),
  })
  .describe('The best match of one place of a geocode_places call.');

type PlaceMatch = z.infer<typeof PlaceMatch>;

const GEOCODING_ANNOTATIONS = {
  readOnlyHint: true,
  idempotentHint: true,
  destructiveHint: false,
  openWorldHint: true,
};

const isBlank = (value: string | null | undefined): boolean =>
  value == null || value.trim().length === 0;

@Injectable()
export class GeocodingTools {
  constructor(@Inject(GEOCODER) private readonly geocoder: Geocoder) {}

  @Tool({
    name: 'geocode_place',
    title: 'Find the coordinates of a place',
    description:
      'Place name or address ("Bakács tér, Budapest", "Cuba") to latitude and longitude, best match first, with a short name and the kind of place. ' +
      "Use it when the user asks where a place is, or when analysed comments mention a place; pass the comment's commentId then. " +
      'Always add the city or country to the query when known, because a bare street name matches many places. ' +
      'It knows local and English names, not Hungarian exonyms or vague areas: when nothing is found retry with the local or English name (Dolomitok -> "Dolomiti", Bécs -> "Wien") at most twice; for a vague area ("a Balaton környékén") geocode the nearest named region and mark the marker approximate. ' +
      'Give only the matches you need (limit 1 by default, ask for more only when the place is ambiguous) and do not repeat a query. ' +
      'To show places on a map pass the lat and lon to show_results (maps); never invent coordinates.',
    inputSchema: z.object({
      query: z
        .string()
        .describe(
          'Place name or address, with the city or country when known, for example "Bakács tér, Budapest" or "Sal Rei, Cabo Verde".',
        ),
      countryCodes: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Comma-separated ISO 3166-1 alpha-2 country codes to restrict the search to, for example hu or hu,sk. Omit when the country is not known.',
        ),
      language: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Language of the returned names as a BCP 47 tag, for example hu. Default hu.',
        ),
      limit: z
        .number()
        .int()
        .default(1)
        .describe(
          'Maximum number of matches (1-5, default 1; more only for an ambiguous place).',
        ),
      commentId: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'When the place comes from a comment you analyse: its Disqus comment ID (DisqusId). Not used for the search; the chat uses it to tie the place to the comment, so always give it then.',
        ),
    }),
    outputSchema: listOf(GeocodeResultSchema),
    annotations: {
      title: 'Find the coordinates of a place',
      ...GEOCODING_ANNOTATIONS,
    },
  })
  async geocodePlace(args: {
    query: string;
    countryCodes: string | null;
    language: string | null;
    limit: number;
    commentId: string | null;
  }) {
    const text = args.query?.trim() ?? '';
    if (text.length === 0) {
      throw new ArgumentError(
        'query is required, for example "Bakács tér, Budapest".',
      );
    }
    if (text.length > 200) {
      throw new ArgumentError(
        'query is too long: give a place name or an address.',
      );
    }
    const results: GeocodeResult[] = await this.geocoder.search(
      text,
      args.countryCodes?.trim().toLowerCase() ?? null,
      isBlank(args.language) ? 'hu' : (args.language as string).trim(),
      Math.min(Math.max(args.limit, 1), 5),
    );
    return listResult(results);
  }

  @Tool({
    name: 'geocode_places',
    title: 'Find the coordinates of several places',
    description:
      'Like geocode_place for up to 10 places in ONE call (cheaper than one call per place), best match only. ' +
      'Put the city or country into every query; retry places with no match under their local or English name in one more call. ' +
      'Every place needs the commentId of the comment that names it (echoed back); for a place with no comment use geocode_place. ' +
      'Never invent coordinates.',
    inputSchema: z.object({
      places: z.array(PlaceQuery).describe('The places to look up, 1-10.'),
      language: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Language of the returned names as a BCP 47 tag. Default hu.',
        ),
    }),
    outputSchema: listOf(PlaceMatch),
    annotations: {
      title: 'Find the coordinates of several places',
      ...GEOCODING_ANNOTATIONS,
    },
  })
  async geocodePlaces({
    places,
    language,
  }: {
    places: PlaceQuery[];
    language: string | null;
  }) {
    if (!places || places.length === 0) {
      throw new ArgumentError(
        'places is required: give 1-10 places with a query each.',
      );
    }
    const lang = isBlank(language) ? 'hu' : (language as string).trim();
    // The geocoders decide how the calls run: Photon answers in parallel; a place it cannot find or a Photon failure
    // falls back to Nominatim, which serialises its calls (one request per second).
    const matches = await Promise.all(
      places.slice(0, MAX_BATCH).map(async (place): Promise<PlaceMatch> => {
        const text = place.query?.trim() ?? '';
        let found: GeocodeResult[] = [];
        if (text.length > 0 && text.length <= 200) {
          found = await this.geocoder.search(
            text,
            place.countryCodes?.trim().toLowerCase() ?? null,
            lang,
            1,
          );
        }
        return {
          query: text,
          commentId: place.commentId,
          match: found[0] ?? null,
        };
      }),
    );
    return listResult(matches);
  }
}
