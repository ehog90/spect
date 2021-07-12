import { Injectable, Logger } from '@nestjs/common';
import * as moment from 'moment';
import { DisqusPost } from 'src/interfaces/rest/post';
import { DisqusThread } from 'src/interfaces/rest/thread';
import { Cursor, DisqusCursoredResponse } from 'src/interfaces/shared';
import { lastValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/axios';

@Injectable()
export class DisqusFetcherService {
  private readonly logger = new Logger(DisqusFetcherService.name);
  private readonly disqusBaseUrl = 'http://disqus.com/api/3.0';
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
          DisqusCursoredResponse<DisqusPost>
        >(`${this.disqusBaseUrl}/forums/listPosts.json`, {
          params,
          headers: {
            Cookie:
              'disqusauth="1|bihasor|0|0|0||366422583|//a.disquscdn.com/1615402798/images/noavatar32.png|0"',
          },
        });
        const response = await lastValueFrom(response$);
        if (response.status < 300 && response.status >= 200) {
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
      latestComment.getTime() >= oldestPossible.getTime()
    );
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
        >(`${this.disqusBaseUrl}/forums/listThreads.json`, { params });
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
    const res: DisqusThread[] = [];
    for (const forumId of forumIds) {
      const lastForForum = await this.getLatestThreadsFromForum(
        forumId,
        fromDate,
      );
      res.push(...lastForForum);
    }
    return res;
  }
}
