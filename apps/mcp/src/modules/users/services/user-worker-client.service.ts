import { Injectable } from '@nestjs/common';
import axios, { type AxiosInstance, type AxiosResponse } from 'axios';

import { ArgumentError } from '../../../common/errors/mcp-errors';

/** The fields of a cached user (`IUserBasic` of the user worker) that the MCP tools expose. */
export type WorkerUser = {
  userId: string;
  status: string | null;
  label: string | null;
  /** Active tiered Disqus block; null when the user is not blocked. */
  disqusBlocked: WorkerUserBlock | null;
  customName: string | null;
  /** Other names the user goes by; null for most users. */
  otherNames: string[] | null;
  lastKnownNames: WorkerUserName[];
};

/** Dates as the worker sent them (ISO 8601). */
export type WorkerUserBlock = {
  type: string | null;
  since: string | null;
  until: string | null;
};

export type WorkerUserName = {
  displayName: string | null;
  userName: string | null;
};

const baseUrl = (variable: string, fallback: string): string =>
  `${(process.env[variable] ?? fallback).replace(/\/+$/, '')}/`;

/** Client for the user search and lookup routes of spect-user-worker (base address from USER_WORKER_URL). */
@Injectable()
export class UserWorkerClient {
  private readonly http: AxiosInstance = axios.create({
    baseURL: baseUrl('USER_WORKER_URL', 'http://localhost:6525'),
    timeout: 30_000,
    validateStatus: () => true,
  });

  async search(keyword: string, limit: number): Promise<WorkerUser[]> {
    const url = `search?keyword=${encodeURIComponent(keyword)}&limit=${limit}`;
    const response = await this.http.get(url);
    ensureSuccess(response, url);
    return toUsers(response.data);
  }

  async getByIds(userIds: string[]): Promise<WorkerUser[]> {
    const response = await this.http.post('user', { userIds });
    ensureSuccess(response, 'user');
    return toUsers(response.data);
  }

  /** Creates or replaces the Disqus block of a user (`PUT /users/{userId}/disqus-block`); returns the updated user. */
  setDisqusBlock(userId: string, type: string): Promise<unknown> {
    return this.sendDisqusBlock(
      'put',
      `users/${encodeURIComponent(userId)}/disqus-block?type=${encodeURIComponent(type)}`,
    );
  }

  /** Lifts the Disqus block of a user (`DELETE /users/{userId}/disqus-block`); returns the updated user. */
  liftDisqusBlock(userId: string): Promise<unknown> {
    return this.sendDisqusBlock(
      'delete',
      `users/${encodeURIComponent(userId)}/disqus-block`,
    );
  }

  private async sendDisqusBlock(
    method: 'put' | 'delete',
    url: string,
  ): Promise<unknown> {
    const response = await this.http.request({
      method,
      url,
      responseType: 'text',
    });
    if (response.status === 400) {
      throw new ArgumentError(
        `The Disqus block was refused (the owner's profile cannot be blocked, or the type is invalid): ${response.data}`,
      );
    }
    ensureSuccess(response, url);
    return JSON.parse(response.data as string);
  }
}

const ensureSuccess = (response: AxiosResponse, url: string): void => {
  if (response.status >= 200 && response.status < 300) {
    return;
  }
  const body =
    typeof response.data === 'string'
      ? response.data
      : JSON.stringify(response.data);
  throw new ArgumentError(
    `User worker returned ${response.status} for ${url}: ${body}`,
  );
};

// The worker's JSON is read leniently, like System.Text.Json with the web defaults: property names in any case,
// a list given as a single object, missing values as defaults.
type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const property = (source: JsonObject, name: string): unknown => {
  if (name in source) {
    return source[name];
  }
  const key = Object.keys(source).find(
    (candidate) => candidate.toLowerCase() === name.toLowerCase(),
  );
  return key === undefined ? undefined : source[key];
};

const text = (source: JsonObject, name: string): string | null => {
  const value = property(source, name);
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new ArgumentError(`The user worker sent a non-string ${name}.`);
  }
  return value;
};

/** SingleOrArrayConverter: an array, a single item as a one-item list, null as an empty list. */
const singleOrArray = <T>(
  value: unknown,
  read: (item: unknown) => T | null,
): T[] | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return [];
  }
  const items = Array.isArray(value) ? value : [value];
  return items.map(read).filter((item): item is T => item !== null);
};

const toUser = (value: unknown): WorkerUser => {
  if (!isObject(value)) {
    throw new ArgumentError(
      'The user worker sent a user that is not an object.',
    );
  }
  const block = property(value, 'disqusBlocked');
  const otherNames = singleOrArray(property(value, 'otherNames'), (item) => {
    if (item !== null && typeof item !== 'string') {
      throw new ArgumentError('The user worker sent a non-string other name.');
    }
    return item as string | null;
  });
  const lastKnownNames = singleOrArray(
    property(value, 'lastKnownNames'),
    (item) =>
      isObject(item)
        ? {
            displayName: text(item, 'displayName'),
            userName: text(item, 'userName'),
          }
        : null,
  );
  return {
    userId: text(value, 'userId') ?? '',
    status: text(value, 'status'),
    label: text(value, 'label'),
    disqusBlocked: isObject(block)
      ? {
          type: text(block, 'type'),
          since: dateText(block, 'since'),
          until: dateText(block, 'until'),
        }
      : null,
    customName: text(value, 'customName'),
    otherNames: otherNames ?? null,
    lastKnownNames: lastKnownNames ?? [],
  };
};

const dateText = (source: JsonObject, name: string): string | null => {
  const value = text(source, name);
  if (value !== null && Number.isNaN(Date.parse(value))) {
    throw new ArgumentError(`The user worker sent an invalid ${name}.`);
  }
  return value;
};

const toUsers = (data: unknown): WorkerUser[] => {
  if (data === null || data === undefined || data === '') {
    return [];
  }
  if (!Array.isArray(data)) {
    throw new ArgumentError('The user worker did not send a list of users.');
  }
  return data.map(toUser);
};
