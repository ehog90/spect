import type Anthropic from '@anthropic-ai/sdk';

import {
  MAX_MAP_MARKERS,
  MAX_USER_CHOICE_OPTIONS,
} from '../../responses/dto/chat-response.dto';
import { LOCATE_PLACES_TOOL } from '../../responses/services/place-locator.service';
import {
  DEFAULT_USER_IMAGES_LIMIT,
  MAX_BACKFILL_HOURS,
  MAX_FORUM_ACTIVITY_DAYS,
} from './show-results';

export const SHOW_RESULTS_TOOL = 'show_results';

/** MCP tool that only builds a comment search; its result becomes a comment search block. */
export const BUILD_COMMENT_SEARCH_TOOL = 'build_comment_search';

/** MCP tool that only builds a regoring search; its result becomes a regoring search block. */
export const BUILD_REGORING_SEARCH_TOOL = 'build_regoring_search';

export const GEOCODE_PLACE_TOOL = 'geocode_place';

/**
 * MCP tools Claude does not get, because the client does that work: for a word cloud the chat returns a word cloud
 * block and the UI builds the cloud itself. Comments are listed and searched only through `build_comment_search`,
 * which returns a comment search block unless Claude sets `process` because the user asked it to work with the
 * comments.
 */
export const CLIENT_SIDE_TOOLS: ReadonlySet<string> = new Set([
  'get_word_cloud',
  'get_word_cloud_window',
  'search_comments',
  'get_last_comments',
  'get_user_comments',
  'search_regorings',
  'get_last_regorings',
  'get_user_regorings',
  // The chat geocodes comment places itself, inside locate_places.
  'geocode_places',
]);

export const LOCATE_PLACES_DEFINITION: Anthropic.Beta.BetaTool = {
  name: LOCATE_PLACES_TOOL,
  description:
    'Find the places named in the comments of one forum and put them on the map, in one call (háromszögelés, ' +
    'triangulation, geolocation). Use it when the user asks for háromszögelés, geolocation (geolokáció, geolocate, ' +
    'helymeghatározás) or the same under another name, or to process the comments of a forum for places. ' +
    'Besides addresses and settlements it finds monuments, sights and other well-known places. The server reads the comments, ' +
    'extracts and geocodes the places, and attaches a marker for each with its comment and author; you do not get ' +
    'the comments or the coordinates, and you must not call show_results with maps or geocode for them. The result ' +
    'is only the number of comments read, the number of places located and the places not found. Use geocode_place ' +
    'for a place the user asks about directly.',
  input_schema: {
    type: 'object',
    properties: {
      forumId: {
        type: 'string',
        description:
          'Disqus forum ID (short name, for example preshaz-1); search_forums finds it from a name.',
      },
      lastHours: {
        type: 'number',
        description:
          'Read the comments of the last this many hours (at most 744). Omit for the newest comments (see limit).',
      },
      lastThread: {
        type: 'boolean',
        description:
          'True to read the newest thread of the forum instead of a period.',
      },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 400,
        description:
          'Maximum number of comments to read, newest first (default 50 without lastHours).',
      },
    },
    required: ['forumId'],
    additionalProperties: false,
  },
};

const idArray = (description: string) => ({
  type: 'array',
  items: { type: 'string' },
  maxItems: 20,
  description,
});

const userIdProperty = {
  type: 'string',
  description:
    'Disqus user ID. Find it with search_users when only a name is known.',
};

const stemProperty = {
  type: 'boolean',
  description:
    'Merge inflected Hungarian word forms (default true). Set false only when the user asks for exact word forms.',
};

export const SHOW_RESULTS_DEFINITION: Anthropic.Beta.BetaTool = {
  name: SHOW_RESULTS_TOOL,
  description:
    'Attach users, comments and threads to your answer, and the user pictures, cadre sheets, word clouds ' +
    'heatmaps and forum activity graphs the user asked for, and the maps of places (from geocode_place), and the backfill and Disqus block choices, and the user choices when it is unclear which user is meant. (Comment lists and searches are not attached here: use ' +
    BUILD_COMMENT_SEARCH_TOOL +
    ' for them, and ' +
    BUILD_REGORING_SEARCH_TOOL +
    ' for regorings.) The client shows users, comments and threads next to your text with ' +
    'all their details (names, status, comment text and images, thread title and link). It loads and shows ' +
    'user pictures, cadre sheets, word clouds, heatmaps and forum activity graphs itself from the parameters you give; you do not ' +
    'see them. Call it once, when you know all the IDs, with the IDs of the entities your answer is about, ' +
    'most relevant first; when you can, call it in the same step as your last other tool calls (for ' +
    'example format_date), then write the final answer. Skip it when the answer is not about specific ' +
    'users, comments or threads and none of the others was asked for.',
  input_schema: {
    type: 'object',
    properties: {
      userIds: idArray('Disqus user IDs (UserId / AuthorUserId).'),
      commentIds: idArray('Disqus comment IDs (DisqusId of comments).'),
      threadIds: idArray('Disqus thread IDs (ThreadId).'),
      userImages: {
        type: 'array',
        maxItems: 10,
        description:
          "A user's last pictures (képek: images and GIFs they posted), one entry per user the user " +
          'asked about. The client loads and shows them; you do not see them, so do not describe them.',
        items: {
          type: 'object',
          properties: {
            userId: userIdProperty,
            limit: {
              type: 'integer',
              minimum: 1,
              maximum: 200,
              description: `How many of the last pictures. Omit when the user named no number; the default is ${DEFAULT_USER_IMAGES_LIMIT}.`,
            },
            kind: {
              type: 'string',
              enum: ['all', 'static', 'animated'],
              description:
                'all (default), static (still images only) or animated (GIFs only).',
            },
            forumId: {
              type: 'string',
              description:
                'Only pictures posted in this Disqus forum ID. Omit for all forums.',
            },
          },
          required: ['userId'],
          additionalProperties: false,
        },
      },
      cadreSheetUserIds: idArray(
        "Disqus user IDs whose cadre sheet (káderlap: the user's full profile page) the user asked " +
          'for. The client opens it. Find the ID with search_users first when only a name is known.',
      ),
      wordClouds: {
        type: 'array',
        maxItems: 10,
        description:
          'Word clouds (szófelhő) the user asked for, one per user. The client builds and shows the ' +
          'cloud from these parameters; you do not see the words, so do not describe them.',
        items: {
          type: 'object',
          properties: {
            userId: userIdProperty,
            days: {
              type: 'integer',
              minimum: 1,
              maximum: 365,
              description:
                'Look back this many days from now. Omit when the user did not name a period; the client then uses its default.',
            },
            hungarianStem: stemProperty,
          },
          required: ['userId'],
          additionalProperties: false,
        },
      },
      slidingWordClouds: {
        type: 'array',
        maxItems: 10,
        description:
          'Sliding-window word clouds (csúszóablakos szófelhő) the user asked for: a cloud of the ' +
          'last few days that the user can slide back in time, up to a year. Use it instead of ' +
          'wordClouds when the user wants to slide, scroll or compare the cloud over time. The ' +
          'client loads and shows it; you do not see the words, so do not describe them.',
        items: {
          type: 'object',
          properties: {
            userId: userIdProperty,
            days: {
              type: 'integer',
              minimum: 1,
              maximum: 365,
              description:
                'Window length in days. Omit when the user named none; the client then uses 5.',
            },
            maxOffsetDays: {
              type: 'integer',
              minimum: 0,
              maximum: 364,
              description:
                'How many days back the window may slide (days + maxOffsetDays is at most 365). Omit for the most possible.',
            },
            hungarianStem: stemProperty,
          },
          required: ['userId'],
          additionalProperties: false,
        },
      },
      forumActivities: {
        type: 'array',
        maxItems: 10,
        description:
          'Forum activity graphs (a fórum aktivitási gráfja: who voted for and replied to whom in the forum over the last days) ' +
          'the user asked to draw or visualise, one per forum. The client loads and draws the graph ' +
          'from these parameters; you do not see the data, so do not describe it.',
        items: {
          type: 'object',
          properties: {
            forumId: {
              type: 'string',
              description:
                'Disqus forum ID of an active forum, for example preshaz-1. Find it with search_forums when only a name is known.',
            },
            days: {
              type: 'integer',
              minimum: 1,
              maximum: MAX_FORUM_ACTIVITY_DAYS,
              description:
                'Whole days back from now (1-7). Omit when the user named no period; the client then shows 1 day.',
            },
          },
          required: ['forumId'],
          additionalProperties: false,
        },
      },
      heatmaps: {
        type: 'array',
        maxItems: 10,
        description:
          'Activity heatmaps (hőtérkép: when someone comments, by hour of the week) the user asked ' +
          "for. Give exactly one of userId (a user's heatmap) or label (the merged heatmap of all " +
          'users with that label, the Label of get_user_details). The client loads and shows it; you ' +
          'do not see the data, so do not describe it.',
        items: {
          type: 'object',
          properties: {
            userId: userIdProperty,
            label: {
              type: 'string',
              description:
                'User label, exactly as get_user_details returns it.',
            },
          },
          additionalProperties: false,
        },
      },
      backfillChoice: {
        type: 'object',
        description:
          'Ask the user which backfill to start (comments or users), when they asked for a backfill ' +
          'without saying which. The client shows the choice and sends the answer as the next message; ' +
          'nothing is started now. Do not use it when the kind is clear: then call ' +
          'start_comment_backfill or start_user_backfill.',
        properties: {
          hours: {
            type: 'integer',
            minimum: 1,
            maximum: MAX_BACKFILL_HOURS,
            description:
              'The hours the user named. Omit when none was named; the client then asks for it too.',
          },
        },
        additionalProperties: false,
      },
      userChoices: {
        type: 'array',
        maxItems: 5,
        description:
          'Ask the user which user they meant, when a name matched several users (search_users) and ' +
          'you cannot tell which one is meant: no exact match, or several exact matches. One entry per ' +
          'ambiguous name. The client loads and shows the candidates and sends the choice as the next ' +
          'message, as "displayName / username"; then carry on with the original question for that ' +
          'user. Do nothing else with the name in this turn, and do not list the candidates in the text. ' +
          'Do not use it when one user is clearly meant.',
        items: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description:
                'The name the user wrote, in its dictionary form (Jinks-et → Jinks).',
            },
            userIds: {
              type: 'array',
              items: { type: 'string' },
              minItems: 2,
              maxItems: MAX_USER_CHOICE_OPTIONS,
              description:
                'Disqus user IDs of the candidates from search_users, most likely first.',
            },
          },
          required: ['query', 'userIds'],
          additionalProperties: false,
        },
      },
      maps: {
        type: 'array',
        maxItems: MAX_MAP_MARKERS,
        description:
          'Places to show on a map (térkép), with the coordinates geocode_place returned: when the user asks where ' +
          'a place is ("Hol van Sal Rei?", "Hol van a Beller Imre utca Budapesten?"), always; and when the comments ' +
          'you were asked to analyse mention a place where someone was or is. One entry per place. ' +
          'The client draws the map; never invent or estimate coordinates: only use lat and lon from geocode_place.',
        items: {
          type: 'object',
          properties: {
            label: {
              type: 'string',
              description: 'Short name of the place, for example "Bakács tér".',
            },
            lat: {
              type: 'number',
              minimum: -90,
              maximum: 90,
              description: 'Latitude from geocode_place.',
            },
            lon: {
              type: 'number',
              minimum: -180,
              maximum: 180,
              description: 'Longitude from geocode_place.',
            },
            address: {
              type: 'string',
              description:
                'Leave it out: the server fills it from the geocoding call.',
            },
            commentId: {
              type: 'string',
              description:
                'Disqus ID of the comment that mentions the place, the same you gave to the geocoding call. Always give it for a place from a comment (the server takes the author from it); omit only when the user asked about the place directly.',
            },
            userId: {
              type: 'string',
              description:
                'Leave it out: the server takes the author from the comment.',
            },
            approximate: {
              type: 'boolean',
              description:
                'True when the place is only an approximation: a vague area or direction ("Szaharától délre") shown by the nearest named region. Omit for an exact place.',
            },
            zoom: {
              type: 'integer',
              minimum: 3,
              maximum: 18,
              description:
                'Suggested zoom: 5 country, 10 city, 14 district, 17 street or square. Optional.',
            },
          },
          required: ['label', 'lat', 'lon'],
          additionalProperties: false,
        },
      },
      disqusBlockChoice: {
        type: 'object',
        description:
          'Ask the user which Disqus block type to apply to a user, when they asked to block the user ' +
          'without saying the type (SMALL = 1 day, MEDIUM = 1 week, LARGE = 1 month, MEGA = indefinite). ' +
          'This is the ONLY way the client receives the choice: a text question alone shows nothing, so always ' +
          'call show_results with this field when the type is missing. ' +
          'The client shows the choice and sends the answer as the next message; nothing is blocked now. ' +
          'Do not use it when the type is clear: then call set_disqus_block.',
        properties: {
          userId: {
            type: 'string',
            description: 'Disqus user ID of the user to block.',
          },
        },
        required: ['userId'],
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  },
};

/** The chat's instructions with the MCP server's tool instructions appended. */
export const systemPrompt = (
  chatPrompt: string,
  mcpInstructions: string | undefined,
): string =>
  !mcpInstructions || mcpInstructions.trim().length === 0
    ? chatPrompt
    : `${chatPrompt.trimEnd()}\n\nAz eszközökről:\n${mcpInstructions}`;
