import { HttpService, Injectable, Logger } from '@nestjs/common';
import * as moment from 'moment';
import { Cursor, DisqusPost, DisqusPostResponse } from 'src/interfaces/disqus';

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
        const response = await this.httpService
          .get<DisqusPostResponse>(
            `${this.disqusBaseUrl}/forums/listPosts.json`,
            { params },
          )
          .toPromise();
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
}
