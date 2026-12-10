import { Injectable } from '@nestjs/common';
import axios, { type AxiosInstance } from 'axios';

import { ArgumentError } from '../../../common/errors/mcp-errors';

/** The broker's BackfillStarted response; the dates as it sent them. */
export type CommentBackfillStarted = {
  backfillId: string;
  startTime: string;
  /** Oldest comment time the run covers. The broker caps the look-back at its comment cache window. */
  earliestTime: string;
};

/** What .NET makes of a missing DateTime: its default value. */
const DEFAULT_DATE_TIME = '0001-01-01T00:00:00';

/**
 * Client for the backfill routes of spect-comment-broker (base address from COMMENT_BROKER_URL). The UI reaches the
 * same route as /api/backfill through its Caddy, which rewrites it to /backfill/backfill.
 */
@Injectable()
export class CommentBrokerClient {
  private readonly http: AxiosInstance = axios.create({
    baseURL: `${(process.env.COMMENT_BROKER_URL ?? 'http://localhost:6700').replace(/\/+$/, '')}/`,
    timeout: 30_000,
    validateStatus: () => true,
    responseType: 'text',
  });

  /** Starts a comment backfill and returns as soon as the broker accepted it. */
  async startBackfill(hours: number): Promise<CommentBackfillStarted> {
    const url = `backfill/backfill?hours=${hours}`;
    const response = await this.http.get<string>(url);
    if (response.status === 409) {
      throw new ArgumentError(
        'A comment backfill is already running, so a new one was not started. Try again when it has finished.',
      );
    }
    if (response.status < 200 || response.status >= 300) {
      throw new ArgumentError(
        `The comment broker returned ${response.status} for ${url}: ${response.data}`,
      );
    }
    const body: unknown = response.data ? JSON.parse(response.data) : null;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new ArgumentError('The comment broker returned an empty response.');
    }
    const value = body as Record<string, unknown>;
    const read = (name: string): unknown =>
      value[name] ??
      value[
        Object.keys(value).find(
          (key) => key.toLowerCase() === name.toLowerCase(),
        ) ?? ''
      ];
    const date = (name: string): string => {
      const item = read(name);
      if (item == null) {
        return DEFAULT_DATE_TIME;
      }
      if (typeof item !== 'string' || Number.isNaN(Date.parse(item))) {
        throw new ArgumentError(`The comment broker sent an invalid ${name}.`);
      }
      return item;
    };
    const backfillId = read('backfillId');
    return {
      backfillId: typeof backfillId === 'string' ? backfillId : '',
      startTime: date('startTime'),
      earliestTime: date('earliestTime'),
    };
  }
}
