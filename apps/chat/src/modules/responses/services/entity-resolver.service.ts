import { Injectable, Logger } from '@nestjs/common';
import axios, { type AxiosInstance, isAxiosError, isCancel } from 'axios';

import { escapeDataString } from '../../../common/utils/dotnet-json';
import { isObject } from '../../../common/utils/json-input';
import {
  buildChoiceReply,
  type UserChoiceBlock,
  type UserChoiceOption,
} from '../dto/chat-response.dto';
import type {
  EntitySelection,
  UserChoiceRequest,
} from '../utils/entity-selection';
import type { KnownEntities, SavedThread } from '../types/saved-thread';

/** A user, comment or watched forum as the Spect API returned it. */
export type ApiEntity = Record<string, unknown>;

/** Runs `work` over the items with at most `parallelism` at a time; the results keep the item order. */
export const mapParallel = async <T, R>(
  items: readonly T[],
  parallelism: number,
  work: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = Array.from({ length: items.length });
  let next = 0;
  const runners = Array.from(
    { length: Math.min(parallelism, items.length) },
    async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index], index);
      }
    },
  );
  await Promise.all(runners);
  return results;
};

/**
 * The Spect API's own entities, kept as the API returned them. The .NET chat read them into its entity classes and
 * wrote them out again, which drops the Mongo `ObjectId` of comments and forums (the API sends it as `id`); the same
 * is done here, so the answer carries the same properties.
 */
const withoutObjectId = (entity: ApiEntity): ApiEntity => {
  if (!Object.hasOwn(entity, 'id')) {
    return entity;
  }
  const copy = { ...entity };
  delete copy.id;
  return copy;
};

/**
 * Turns the user, comment and thread IDs Claude picked into the Spect API's own entities. Users and comments are
 * loaded from the Spect API, so they carry everything the API returns (images, votes, benchmarks, ...). The API has no
 * thread-by-ID route, so threads come from the thread data the MCP tools returned during the conversation.
 */
@Injectable()
export class EntityResolver {
  private readonly logger = new Logger(EntityResolver.name);
  private readonly http: AxiosInstance = axios.create({
    baseURL:
      (process.env.SPECT_API_URL ?? 'http://localhost:5003').replace(
        /\/+$/,
        '',
      ) + '/',
    timeout: 30_000,
    // Every status is handled here; the body is parsed here so a bad one is caught like the .NET JsonException.
    validateStatus: () => true,
    responseType: 'text',
    transformResponse: (data: unknown) => data,
  });

  async resolve(
    selection: EntitySelection,
    known: KnownEntities,
    signal?: AbortSignal,
  ): Promise<{
    users: ApiEntity[];
    comments: ApiEntity[];
    threads: SavedThread[];
  }> {
    const users = this.fetchAll(
      selection.userIds,
      (id) => `api/users/${escapeDataString(id)}`,
      signal,
    );
    // The comments of the map's markers are not attached: the client loads them from the map comments block.
    const mapCommentIds = selection.mapCommentIds;
    const comments = this.fetchAll(
      selection.commentIds.filter((id) => !mapCommentIds.has(id)),
      (id) => `api/comments/${escapeDataString(id)}`,
      signal,
    );
    const threads = selection.threadIds
      .map((id) => known.threads.get(id))
      .filter((thread): thread is SavedThread => thread !== undefined);
    return {
      users: await users,
      comments: (await comments).map(withoutObjectId),
      threads,
    };
  }

  /**
   * Hydrates the user choices: loads every candidate from `GET /api/users/{userId}` and builds the
   * `displayName / username` reply of each. Candidates the API does not know are dropped, and a choice with no
   * candidate left is dropped too.
   */
  async resolveUserChoices(
    requests: UserChoiceRequest[],
    signal?: AbortSignal,
  ): Promise<UserChoiceBlock[]> {
    const blocks: UserChoiceBlock[] = [];
    for (const request of requests) {
      const users = await this.fetchAll(
        request.userIds,
        (id) => `api/users/${escapeDataString(id)}`,
        signal,
      );
      const options: UserChoiceOption[] = users
        .filter(
          (user) => typeof user.userId === 'string' && user.userId.length > 0,
        )
        .map((user) => {
          const userId = user.userId as string;
          const names = isObject(user.lastKnownNames)
            ? user.lastKnownNames
            : null;
          const displayName =
            typeof names?.displayName === 'string' ? names.displayName : null;
          const username =
            typeof names?.userName === 'string' ? names.userName : null;
          return {
            userId,
            displayName,
            username,
            reply: buildChoiceReply(userId, displayName, username),
            user,
          };
        });
      if (options.length > 0) {
        blocks.push({ query: request.query, options });
      }
    }
    return blocks;
  }

  /** Comments from `POST /api/comments/by-ids` (at most 1000 IDs); unknown IDs are skipped. */
  async fetchCommentsByIds(
    ids: string[],
    signal?: AbortSignal,
  ): Promise<ApiEntity[]> {
    if (ids.length === 0) {
      return [];
    }
    try {
      const response = await this.http.post<string>(
        'api/comments/by-ids',
        { commentIds: ids.slice(0, 1000) },
        { signal },
      );
      if (response.status < 200 || response.status > 299) {
        throw new Error(
          `Response status code does not indicate success: ${response.status}.`,
        );
      }
      const body: unknown = JSON.parse(response.data);
      if (body !== null && !Array.isArray(body)) {
        throw new SyntaxError('The comments are not a list.');
      }
      return (body ?? []).filter(isObject).map(withoutObjectId);
    } catch (error) {
      if (isCancellation(error, signal)) {
        throw error;
      }
      this.logger.warn(
        `Could not load the comments by ID from the Spect API: ${describe(error)}`,
      );
      return [];
    }
  }

  /** One user from `GET /api/users/{userId}`; null when the API does not know them. */
  fetchUser(userId: string, signal?: AbortSignal): Promise<ApiEntity | null> {
    return this.fetch(`api/users/${escapeDataString(userId)}`, signal);
  }

  /** One watched forum from `GET /api/watched-forums/{disqusId}`; null when the API does not know it. */
  async fetchForum(
    forumId: string,
    signal?: AbortSignal,
  ): Promise<ApiEntity | null> {
    const forum = await this.fetch(
      `api/watched-forums/${escapeDataString(forumId)}`,
      signal,
    );
    return forum && withoutObjectId(forum);
  }

  private async fetchAll(
    ids: string[],
    url: (id: string) => string,
    signal?: AbortSignal,
  ): Promise<ApiEntity[]> {
    // Keep the order Claude gave, drop IDs the API does not know.
    const results = await mapParallel(ids, 8, (id) =>
      this.fetch(url(id), signal),
    );
    return results.filter((entity): entity is ApiEntity => entity !== null);
  }

  private async fetch(
    url: string,
    signal?: AbortSignal,
  ): Promise<ApiEntity | null> {
    try {
      const response = await this.http.get<string>(url, { signal });
      if (response.status === 404 || response.status === 204) {
        return null;
      }
      if (response.status < 200 || response.status > 299) {
        throw new Error(
          `Response status code does not indicate success: ${response.status}.`,
        );
      }
      const body: unknown = JSON.parse(response.data);
      if (body !== null && !isObject(body)) {
        throw new SyntaxError('The entity is not an object.');
      }
      return body;
    } catch (error) {
      if (isCancellation(error, signal)) {
        throw error;
      }
      this.logger.warn(
        `Could not load ${url} from the Spect API: ${describe(error)}`,
      );
      return null;
    }
  }
}

const isCancellation = (error: unknown, signal?: AbortSignal): boolean =>
  isCancel(error) || signal?.aborted === true;

const describe = (error: unknown): string =>
  isAxiosError(error)
    ? `${error.code ?? ''} ${error.message}`.trim()
    : error instanceof Error
      ? error.message
      : String(error);
