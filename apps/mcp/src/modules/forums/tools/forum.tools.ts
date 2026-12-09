import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ForumRepositoryService } from '../services/forum-repository.service';
import { ArgumentError } from '../../../common/errors/mcp-errors';
import { listOf, listResult, readOnly } from '../../../common/utils/mcp-schema';
import { toWatchedForumDto, WatchedForumDto } from '../dto/watched-forum.dto';
import { fold } from '../../../common/utils/text';

@Injectable()
export class ForumTools {
  constructor(private readonly forumRepository: ForumRepositoryService) {}

  @Tool({
    name: 'get_watched_forums',
    title: 'Get watched forums',
    description:
      'Get all Disqus forums watched by Spect, including those whose ingestion is paused (Deactivated). The DisqusId of a forum is the ForumId of comments and threads.',
    inputSchema: z.object({}),
    outputSchema: listOf(WatchedForumDto),
    annotations: readOnly('Get watched forums'),
  })
  async getWatchedForums() {
    const forums = await this.forumRepository.getAllWatchedForums();
    return listResult(forums.map(toWatchedForumDto));
  }

  @Tool({
    name: 'get_watched_forum',
    title: 'Get watched forum',
    description:
      'Get a watched Disqus forum by its Disqus ID. Fails when the forum is not watched.',
    inputSchema: z.object({
      forumId: z
        .string()
        .describe(
          'Disqus forum ID (short name), for example the ForumId of a comment or thread.',
        ),
    }),
    outputSchema: WatchedForumDto,
    annotations: readOnly('Get watched forum'),
  })
  async getWatchedForum({ forumId }: { forumId: string }) {
    const forum = await this.forumRepository.getWatchedForum(forumId);
    if (!forum) {
      throw new ArgumentError(`No watched forum with ID ${forumId}.`);
    }
    return toWatchedForumDto(forum);
  }

  @Tool({
    name: 'search_forums',
    title: 'Search active forums by name',
    description:
      'Find the active watched forums (those still ingested; forums whose ingestion is paused are left out) whose name or Disqus ID contains the text, ignoring case and accents: ' +
      '"présház" and "preshaz" both find the forum Présház with DisqusId preshaz-1. Use it to get the forum ID from a forum name. Without a name, all active forums are returned.',
    inputSchema: z.object({
      name: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Part of the forum name or Disqus ID, for example "présház". Omit to list all active forums.',
        ),
    }),
    outputSchema: listOf(WatchedForumDto),
    annotations: readOnly('Search active forums by name'),
  })
  async searchForums({ name }: { name: string | null }) {
    const forums = await this.forumRepository.getActiveWatchedForums();
    const wanted = fold(name);
    const result = forums
      .filter(
        (forum) =>
          !forum.deactivated &&
          (wanted.length === 0 ||
            fold(forum.name).includes(wanted) ||
            fold(forum.disqusId).includes(wanted)),
      )
      .sort((a, b) =>
        (a.name ?? '').localeCompare(b.name ?? '', 'hu', {
          sensitivity: 'accent',
        }),
      )
      .map(toWatchedForumDto);
    return listResult(result);
  }
}
