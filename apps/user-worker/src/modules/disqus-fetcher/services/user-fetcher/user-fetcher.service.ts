import { UserStatus } from '@ehog90/spect-entities/user';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { lastValueFrom } from 'rxjs';

import { DisqusUser, DisqusUserResponse } from '../../entities/user.types';

@Injectable()
export class UserFetcherService {
  private readonly logger = new Logger(UserFetcherService.name);
  private readonly disqusBaseUrl = 'http://disqus.com/api/3.0';
  private readonly requestTimeoutMs = 10_000;
  private readonly genericApiKey =
    process.env.GENERIC_API_KEY ??
    'E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F';

  constructor(private httpService: HttpService) {}

  public async getUserInfo(userId: string): Promise<[UserStatus, DisqusUser]> {
    try {
      const params: any = {
        api_key: this.genericApiKey,
        user: userId,
      };
      const responseObservable = this.httpService.get<DisqusUserResponse>(
        `${this.disqusBaseUrl}/users/details.json`,
        {
          params,
          timeout: this.requestTimeoutMs,
        },
      );
      const response = await lastValueFrom(responseObservable);
      if (response.status < 300 && response.status >= 200) {
        const { data } = response;
        return ['ALIVE', data.response];
      } else if (response.status == 400) {
        return ['DELETED', null];
      } else {
        return ['ALIVE', null];
      }
    } catch (error) {
      const statusMessage: string = error?.response?.data?.response ?? '';
      this.logger.warn(
        `Failed to obtain user information for id ${userId}: '${statusMessage}'`,
      );
      if (statusMessage.indexOf(`Unable to find user '${userId}'`) !== -1) {
        return ['DELETED', null];
      }
    }
    return ['ALIVE', null];
  }
}
