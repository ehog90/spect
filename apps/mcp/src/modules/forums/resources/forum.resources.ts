import { Injectable } from '@nestjs/common';
import { Prompt, ResourceTemplate } from '@nestjs/mcp';
import * as z from 'zod';

import { McpError } from '../../../common/errors/mcp-errors';
import { ForumRepositoryService } from '../services/forum-repository.service';
import { toWatchedForumDto } from '../dto/watched-forum.dto';

export const FORUM_URI_PREFIX = 'spect://forums/';
const MIME_TYPE = 'application/json';

/** Uri.EscapeDataString: everything but the RFC 3986 unreserved characters is percent-encoded. */
const escapeDataString = (value: string): string =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** Accepts a bare forum ID or a `spect://forums/{forumId}` URI. */
export const parseForumId = (value: string | null | undefined): string => {
  let id = value?.trim() ?? '';
  if (id.toLowerCase().startsWith(FORUM_URI_PREFIX)) {
    id = decodeURIComponent(id.slice(FORUM_URI_PREFIX.length)).trim();
  }
  if (id.length === 0) {
    throw new McpError('forumId is required.');
  }
  return id;
};

/**
 * A watched Disqus forum as an MCP resource, `spect://forums/{forumId}`, and the `forum` prompt (`/forum @présház`
 * in the SPECT chat), which embeds it. Clients find the IDs with `search_forums` (the .NET server also offered
 * completion; it is not part of this server).
 */
@Injectable()
export class ForumResources {
  constructor(private readonly forumRepository: ForumRepositoryService) {}

  /** The resource contents of one watched forum (case-insensitive ID); fails when it is not watched. */
  async read(forumId: string) {
    const id = parseForumId(forumId);
    const forums = await this.forumRepository.getAllWatchedForums();
    const forum = forums.find(
      (f) => f.disqusId?.toLowerCase() === id.toLowerCase(),
    );
    if (!forum) {
      throw new McpError(`No watched forum with ID ${id}.`);
    }
    return {
      uri: FORUM_URI_PREFIX + escapeDataString(forum.disqusId),
      mimeType: MIME_TYPE,
      text: JSON.stringify(toWatchedForumDto(forum)),
    };
  }

  @ResourceTemplate({
    uriTemplate: `${FORUM_URI_PREFIX}{forumId}`,
    name: 'forum',
    title: 'Spect forum',
    mimeType: MIME_TYPE,
    description:
      'A Disqus forum watched by Spect: Disqus ID (the ForumId of comments and threads), name, and whether its ingestion is paused (Deactivated).',
  })
  async getForum({ forumId }: { forumId: string }) {
    return { contents: [await this.read(decodeURIComponent(forumId))] };
  }

  @Prompt({
    name: 'forum',
    title: 'Forum',
    description:
      'Pick a forum and choose what to do with it: activity graph, last active users, last comments and regorings, newest threads.',
    argsSchema: z.object({
      forumId: z
        .string()
        .describe(
          'Disqus forum ID (short name), or a spect://forums/{forumId} resource URI. Completion offers the IDs of forums matching the typed name.',
        ),
    }),
  })
  async forum({ forumId }: { forumId: string }) {
    const resource = await this.read(forumId);
    return {
      description: 'The picked forum and what can be done with it.',
      messages: [
        {
          role: 'user' as const,
          content: { type: 'resource' as const, resource },
        },
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text:
              'I picked this forum. Name it in one short sentence (say when its ingestion is paused), then\n' +
              'ask what to do with it, offering: activity graph (1 or 7 days), the last active users, last\n' +
              'comments, last regorings, newest threads. Do nothing else until I choose.',
          },
        },
      ],
    };
  }
}
