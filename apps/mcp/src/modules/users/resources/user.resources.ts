import { Injectable } from '@nestjs/common';
import { Prompt, ResourceTemplate } from '@nestjs/mcp';
import type {
  GetPromptResult,
  ReadResourceResult,
} from '@modelcontextprotocol/server';
import * as z from 'zod';

import { McpError } from '../../../common/errors/mcp-errors';
import { toUserDetails } from '../dto/user-details.dto';
import { UserWorkerClient } from '../services/user-worker-client.service';

export const USER_URI_PREFIX = 'spect://users/';
const MIME_TYPE = 'application/json';

type TextResourceContents = { uri: string; mimeType: string; text: string };

/** JSON without the null values, as the SDK's default serializer options wrote it. */
const withoutNulls = (value: unknown): string =>
  JSON.stringify(value, (_key, item) => (item === null ? undefined : item));

/** Accepts a bare user ID or a spect://users/{userId} URI. */
export const parseUserId = (value: string | null | undefined): string => {
  let id = value?.trim() ?? '';
  if (id.toLowerCase().startsWith(USER_URI_PREFIX)) {
    id = decodeURIComponent(id.slice(USER_URI_PREFIX.length)).trim();
  }
  if (id.length === 0) {
    throw new McpError('userId is required.');
  }
  return id;
};

/**
 * A Spect user as an MCP resource, spect://users/{userId}: the user details as JSON. Clients find the IDs with
 * search_users.
 */
@Injectable()
export class UserResources {
  constructor(private readonly userWorker: UserWorkerClient) {}

  @ResourceTemplate({
    uriTemplate: `${USER_URI_PREFIX}{userId}`,
    name: 'user',
    title: 'Spect user',
    mimeType: MIME_TYPE,
    description:
      'A Disqus user from the user cache: names (custom name = SPECT-es név, other names = egyéb ismert nevek, Disqus names), status, Disqus block, label (gyűjtőcímke).',
  })
  async getUser({ userId }: { userId: string }): Promise<ReadResourceResult> {
    // The template variable arrives escaped; .NET bound it unescaped.
    let id = userId;
    try {
      id = decodeURIComponent(userId);
    } catch {
      // Not valid percent-encoding: used as it is.
    }
    return { contents: [await this.read(id)] };
  }

  /**
   * The user prompt (/user @name in the SPECT chat): the picked user as an embedded resource, and the ask to offer
   * what can be done with them. The SPECT chat answers it itself; other MCP clients get the text for their model.
   */
  @Prompt({
    name: 'user',
    title: 'User',
    description:
      'Pick a user and choose what to do with them: cadre sheet, pictures, heatmap, word clouds, last comments and regorings, votes, Disqus block.',
    argsSchema: z.object({
      userId: z
        .string()
        .describe(
          'Disqus user ID, or a spect://users/{userId} resource URI. Completion offers the IDs of users matching the typed name.',
        ),
    }),
  })
  async user({ userId }: { userId: string }): Promise<GetPromptResult> {
    const resource = await this.read(userId);
    return {
      description: 'The picked user and what can be done with them.',
      messages: [
        { role: 'user', content: { type: 'resource', resource } },
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'I picked this user. Name them in one short sentence, then ask what to do with them, offering:',
              'cadre sheet, pictures, heatmap, word cloud (1 or 7 days), sliding word cloud, last comments,',
              'last regorings, the votes they cast, the votes they received, their vote balance (last 24 hours),',
              'Disqus block, and lifting the Disqus block when they are blocked. Do nothing else until I choose.',
            ].join('\n'),
          },
        },
      ],
    };
  }

  /** The resource contents of one user; fails when the user is not in the cache. */
  private async read(userId: string): Promise<TextResourceContents> {
    const id = parseUserId(userId);
    const users = await this.userWorker.getByIds([id]);
    const user = users[0];
    if (!user) {
      throw new McpError(`No cached user with ID ${id}.`);
    }
    return {
      uri: USER_URI_PREFIX + encodeURIComponent(user.userId),
      mimeType: MIME_TYPE,
      text: withoutNulls(toUserDetails(user)),
    };
  }
}
