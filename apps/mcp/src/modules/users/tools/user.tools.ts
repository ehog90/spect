import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { listOf, listResult, readOnly } from '../../../common/utils/mcp-schema';
import { formatDate, type FormattedDate } from '../../dates/tools/date.tools';
import { parseDateTimeOffset } from '../../dates/utils/dotnet-date-format';
import {
  LastKnownName,
  toUserDetails,
  UserDetails,
} from '../dto/user-details.dto';
import {
  type WorkerUser,
  UserWorkerClient,
} from '../services/user-worker-client.service';

const HUNGARIAN_TERMS =
  'In Hungarian: CustomName is "SPECT-es név", DisplayName is "főelnevezés", OtherNames are "egyéb ismert nevek", Label is "gyűjtőcímke"; use these terms when answering in Hungarian.';

const USER_ID = z.string().describe('Disqus user ID, for example 278741749.');

export const UserBlockInfo = z
  .object({
    userId: z.string().describe('Disqus user ID.'),
    blocked: z
      .boolean()
      .describe(
        'True when the user has an active Disqus block (Type is set); false when the user is not blocked.',
      ),
    type: z
      .string()
      .nullable()
      .describe(
        'Block type: SMALL, MEDIUM, LARGE or MEGA. Null when not blocked.',
      ),
    hungarianName: z
      .string()
      .nullable()
      .describe(
        'Hungarian name of the block type: kisblokk, középblokk, nagyblokk or megablokk. Null when not blocked.',
      ),
    since: z
      .string()
      .nullable()
      .describe(
        'When the block started, ISO 8601 after time zone conversion. Null when not blocked or unknown.',
      ),
    sinceFormatted: z
      .string()
      .nullable()
      .describe(
        'The start of the block formatted in the asked language and time zone. Null when not blocked or unknown.',
      ),
    until: z
      .string()
      .nullable()
      .describe(
        'When the block expires, ISO 8601 after time zone conversion. Null when not blocked or for an indefinite (MEGA) block.',
      ),
    untilFormatted: z
      .string()
      .nullable()
      .describe(
        'The end of the block formatted in the asked language and time zone. Null when not blocked or for an indefinite (MEGA) block.',
      ),
    indefinite: z
      .boolean()
      .describe('True when the block has no end date (MEGA).'),
    timeZone: z.string().describe('The time zone the dates were converted to.'),
    language: z
      .string()
      .describe(
        'The language (culture) the dates were formatted with; empty for the invariant culture.',
      ),
  })
  .describe(
    'The Disqus block of a user, with its dates formatted in the asked language and time zone.',
  );

export type UserBlockInfo = z.infer<typeof UserBlockInfo>;

const HUNGARIAN_BLOCK_NAMES: Record<string, string> = {
  SMALL: 'kisblokk',
  MEDIUM: 'középblokk',
  LARGE: 'nagyblokk',
  MEGA: 'megablokk',
};

const isBlank = (value: string | null | undefined): boolean =>
  value == null || value.trim().length === 0;

@Injectable()
export class UserTools {
  constructor(private readonly userWorker: UserWorkerClient) {}

  @Tool({
    name: 'search_users',
    title: 'Search users',
    description:
      'Search Disqus users by display name or username. Also matches the custom name and the other names (OtherNames), so a result\'s Disqus name may differ from the keyword: a result whose CustomName or an OtherNames entry matches the keyword is the user searched for. Returns matching users with their IDs, which the other tools need. Name a user as "CustomName (DisqusName)", else "matching OtherNames entry (DisqusName)", else DisqusName. Only cached users are found. ' +
      HUNGARIAN_TERMS,
    inputSchema: z.object({
      keyword: z
        .string()
        .describe('Text to match against display name or username.'),
      limit: z
        .number()
        .int()
        .default(10)
        .describe('Maximum number of users to return (1-100, default 10).'),
    }),
    outputSchema: listOf(UserDetails),
    annotations: readOnly('Search users'),
  })
  async searchUsers({ keyword, limit }: { keyword: string; limit: number }) {
    const users = await this.userWorker.search(
      keyword,
      Math.min(Math.max(limit, 1), 100),
    );
    return listResult(users.map(toUserDetails));
  }

  @Tool({
    name: 'get_user_details',
    title: 'Get user details',
    description:
      'Get the details of a Disqus user by user ID: status, Disqus block, label, custom name, other names and known names. Name the user as "CustomName (DisqusName)", else "OtherNames entry (DisqusName)", else DisqusName; DisqusName is the name the user chose on Disqus, not a former name. Fails when the user is not in the cache. ' +
      HUNGARIAN_TERMS,
    inputSchema: z.object({ userId: USER_ID }),
    outputSchema: UserDetails,
    annotations: readOnly('Get user details'),
  })
  async getUserDetails({ userId }: { userId: string }) {
    return toUserDetails(await this.getCachedUser(userId));
  }

  @Tool({
    name: 'get_user_last_names',
    title: 'Get user names',
    description:
      "Get the names a Disqus user is known by. In order of priority: the custom name (if set), the other names, then the names reported by Disqus (not former names). The first one must be used as the user's name. Fails when the user is not in the cache. " +
      HUNGARIAN_TERMS,
    inputSchema: z.object({ userId: USER_ID }),
    outputSchema: listOf(LastKnownName),
    annotations: readOnly('Get user names'),
  })
  async getUserLastNames({ userId }: { userId: string }) {
    return listResult(
      toUserDetails(await this.getCachedUser(userId)).lastKnownNames,
    );
  }

  @Tool({
    name: 'get_user_block',
    title: 'Get the Disqus block of a user',
    description:
      'Tell whether a Disqus user is blocked, and if so the block type (SMALL kisblokk, MEDIUM középblokk, LARGE nagyblokk, MEGA megablokk), when it started and when it ends (no end for MEGA). ' +
      'The dates come already formatted in the given language and time zone: use the formatted values in the answer, do not format them again. ' +
      "Always pass the language of the user's prompt as language (for example hu for a Hungarian prompt). Fails when the user is not in the cache. " +
      'Answer in one short sentence, like these examples (Jinks is the user\'s name): not blocked: "Nincs blokkolva Jinks"; with an end: "Jinks jelenleg kisblokkon van eddig: holnap 11:12" (say ma or holnap instead of the date when the end is today or tomorrow, otherwise use the formatted date); MEGA: "Jinks megablokkon van határozatlan ideig."',
    inputSchema: z.object({
      userId: USER_ID,
      language: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'BCP 47 language tag of the prompt, for example hu, en or de. Defaults to hu.',
        ),
      timeZone: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'IANA time zone for the dates, for example Europe/Budapest. Defaults to Europe/Budapest.',
        ),
      format: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Date format: a .NET standard format (f long date with short time, g general, D long date, ...) or a custom pattern. Default: f.',
        ),
    }),
    outputSchema: UserBlockInfo,
    annotations: readOnly('Get the Disqus block of a user'),
  })
  async getUserBlock(args: {
    userId: string;
    language: string | null;
    timeZone: string | null;
    format: string | null;
  }): Promise<UserBlockInfo> {
    const user = await this.getCachedUser(args.userId);
    const language = isBlank(args.language) ? 'hu' : (args.language as string);
    const block = user.disqusBlocked;
    const zone = isBlank(args.timeZone)
      ? 'Europe/Budapest'
      : (args.timeZone as string).trim();
    if (block === null || isBlank(block.type)) {
      return {
        userId: user.userId,
        blocked: false,
        type: null,
        hungarianName: null,
        since: null,
        sinceFormatted: null,
        until: null,
        untilFormatted: null,
        indefinite: false,
        timeZone: zone,
        language,
      };
    }
    // The worker sends UTC; a value without an offset is read as UTC too.
    const format = (value: string | null): FormattedDate | null => {
      const parsed = value === null ? null : parseDateTimeOffset(value);
      return parsed === null
        ? null
        : formatDate(parsed, language, args.format, zone);
    };
    const since = format(block.since);
    const until = format(block.until);
    const type = (block.type as string).trim().toUpperCase();
    return {
      userId: user.userId,
      blocked: true,
      type,
      hungarianName: HUNGARIAN_BLOCK_NAMES[type] ?? null,
      since: since?.iso ?? null,
      sinceFormatted: since?.formatted ?? null,
      until: until?.iso ?? null,
      untilFormatted: until?.formatted ?? null,
      indefinite: until === null,
      timeZone: zone,
      language: since?.language ?? until?.language ?? language,
    };
  }

  private async getCachedUser(userId: string): Promise<WorkerUser> {
    const users = await this.userWorker.getByIds([userId]);
    const user = users[0];
    if (!user) {
      throw new ArgumentError(`No cached user with ID ${userId}.`);
    }
    return user;
  }
}
