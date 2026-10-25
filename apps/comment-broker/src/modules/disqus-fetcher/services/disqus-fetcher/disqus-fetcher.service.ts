import {
  Cursor,
  DisqusCursoredResponse,
  DisqusPost,
  DisqusResponse,
  DisqusThread,
} from '@ehog90/spect-entities';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import moment from 'moment';
import { lastValueFrom } from 'rxjs';

import { wait } from '../../../../utils/wait';

const maxFailedAttempts = 3;
const retryDelayMs = 1000;

@Injectable()
export class DisqusFetcherService {
  private readonly logger = new Logger(DisqusFetcherService.name);
  private readonly disqusBaseUrl = 'http://disqus.com/api/3.0';
  private readonly requestTimeoutMs = 10_000;
  private readonly genericApiKey =
    process.env.GENERIC_API_KEY ??
    'E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F';

  constructor(private httpService: HttpService) {}

  public async getLatestCommentFromForum(
    forumId: string,
    fromDate: Date,
  ): Promise<DisqusPost[]> {
    const comments: DisqusPost[] = [];
    let cursor: Cursor = null;
    let latestComment = new Date();
    const oldestPossible = fromDate;
    let failedAttempts = 0;
    while (true) {
      const params: any = {
        api_key: this.genericApiKey,
        forum: forumId,
        limit: 100,
      };
      if (cursor != null && cursor.hasNext) {
        params.cursor = cursor.next;
      }
      try {
        const response$ = this.httpService.get<
          DisqusCursoredResponse<DisqusPost>
        >(`${this.disqusBaseUrl}/forums/listPosts.json`, {
          params,
          timeout: this.requestTimeoutMs,
          headers: {
            Cookie:
              'disqusauth="1|bihasor|0|0|0||366422583|//a.disquscdn.com/1615402798/images/noavatar32.png|0"',
          },
        });
        const response = await lastValueFrom(response$);
        if (response.status < 300 && response.status >= 200) {
          failedAttempts = 0;
          const { data } = response;
          for (const comment of data.response) {
            latestComment = moment.utc(comment.createdAt).toDate();
            if (latestComment.getTime() < oldestPossible.getTime()) {
              break;
            }
            comments.push(comment);
          }
          cursor = data.cursor;
        } else {
          failedAttempts++;
          this.logger.warn(
            `⚠️ Failed to check comments from ${forumId}: ${response.status}`,
          );
        }
      } catch (error) {
        failedAttempts++;
        this.logger.warn(`⚠️ Failed to check comments from ${forumId}`);
      }
      if (failedAttempts >= maxFailedAttempts) {
        this.logger.error(
          `🛑 Giving up on comments from ${forumId} after ${failedAttempts} failed attempts`,
        );
        break;
      }
      if (failedAttempts > 0) {
        await wait(retryDelayMs * failedAttempts);
        continue;
      }
      if (
        cursor == null ||
        !cursor.hasNext ||
        latestComment.getTime() < oldestPossible.getTime()
      ) {
        break;
      }
    }
    return comments;
  }
  public async getLatestThreadsFromForum(
    forumId: string,
    fromDate: Date,
  ): Promise<DisqusThread[]> {
    const threads: DisqusThread[] = [];
    let cursor: Cursor = null;
    let latestThread = new Date();
    const oldestPossible = fromDate;
    do {
      const params: any = {
        api_key: this.genericApiKey,
        forum: forumId,
        limit: 100,
      };
      if (cursor != null && cursor.hasNext) {
        params.cursor = cursor.next;
      }
      try {
        const response$ = this.httpService.get<
          DisqusCursoredResponse<DisqusThread>
        >(`${this.disqusBaseUrl}/forums/listThreads.json`, {
          params,
          timeout: this.requestTimeoutMs,
        });
        const response = await lastValueFrom(response$);
        if (response.status < 300 && response.status >= 200) {
          const { data } = response;
          for (const thread of data.response) {
            latestThread = moment.utc(thread.createdAt).toDate();
            if (latestThread.getTime() < oldestPossible.getTime()) {
              break;
            }
            threads.push(thread);
          }
          cursor = data.cursor;
        } else {
          this.logger.warn(
            `Failed to check comments from ${forumId}: ${response.status}`,
          );
        }
      } catch (error) {
        this.logger.warn(`Failed to check comments from ${forumId}`);
      }
    } while (
      cursor != null &&
      cursor.hasNext &&
      latestThread.getTime() >= oldestPossible.getTime()
    );
    return threads;
  }

  public async getLatestThreadsForForums(
    forumIds: string[],
    fromDate: Date,
  ): Promise<DisqusThread[]> {
    const threadsByForum = await Promise.all(
      forumIds.map((forumId) =>
        this.getLatestThreadsFromForum(forumId, fromDate),
      ),
    );
    return threadsByForum.flat();
  }

  public async getThreadInfo(threadId: string): Promise<DisqusThread> {
    try {
      const params: any = {
        api_key: this.genericApiKey,
        thread: threadId,
      };
      const responseObservable = this.httpService.get<
        DisqusResponse<DisqusThread>
      >(`${this.disqusBaseUrl}/threads/details.json`, {
        params,
        timeout: this.requestTimeoutMs,
      });
      const response = await lastValueFrom(responseObservable);
      return response.data?.response;
    } catch (error) {
      const statusMessage: string = error?.response?.data?.response ?? '';
      this.logger.warn(
        `Failed to obtain thread information for id ${threadId}: '${statusMessage}'`,
      );
    }
    return null;
  }

  public async extractThreadDescription(
    threadId: string,
    threadUrl: string,
  ): Promise<string> {
    try {
      const params: any = {
        url: threadUrl,
      };
      const responseObservable = this.httpService.get<any>(
        `https://extract.services.disqus.com`,
        {
          params,
          timeout: this.requestTimeoutMs,
        },
      );
      const response = await lastValueFrom(responseObservable);
      return response.data?.[0]?.description;
    } catch (error) {
      const statusMessage: string = error?.response?.data?.response ?? '';
      this.logger.warn(
        `Failed to obtain thread description for id ${threadId}: '${statusMessage}'`,
      );
    }
    return null;
  }
}
