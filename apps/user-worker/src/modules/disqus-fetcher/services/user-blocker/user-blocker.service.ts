import { HttpService } from '@nestjs/axios';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { lastValueFrom } from 'rxjs';

type DisqusCredential = {
  apiKey: string;
  accessToken: string;
  secret: string;
};

type DisqusActionResponse = { code: number; response: unknown };

const missingCredentialMessage =
  'Incomplete Disqus credential: set REGOR_DISQUS_API_KEY, REGOR_DISQUS_API_SECRET and REGOR_DISQUS_ACCESS_TOKEN';

@Injectable()
export class UserBlockerService implements OnModuleInit {
  private readonly logger = new Logger(UserBlockerService.name);
  private readonly disqusBaseUrl = 'http://disqus.com/api/3.0';
  private readonly requestTimeoutMs = 30_000;
  private credential?: DisqusCredential;

  constructor(private readonly httpService: HttpService) {}

  public onModuleInit(): void {
    const {
      REGOR_DISQUS_API_KEY: apiKey,
      REGOR_DISQUS_ACCESS_TOKEN: accessToken,
      REGOR_DISQUS_API_SECRET: secret,
    } = process.env;
    if (apiKey && accessToken && secret) {
      this.credential = { apiKey, accessToken, secret };
    } else {
      this.logger.warn(missingCredentialMessage);
    }
  }

  /** Blocks the user on Disqus. Throws when Disqus doesn't confirm it. */
  public async blockUser(userId: string): Promise<void> {
    await this.post('users/block/create.json', userId);
    this.logger.log(`🔨 Blocked ${userId} on Disqus`);
  }

  /** Unblocks the user on Disqus. Throws when Disqus doesn't confirm it. */
  public async unblockUser(userId: string): Promise<void> {
    await this.post('users/block/delete.json', userId);
    this.logger.log(`🔓 Unblocked ${userId} on Disqus`);
  }

  private async post(path: string, userId: string): Promise<void> {
    const { credential } = this;
    if (!credential) {
      throw new Error(missingCredentialMessage);
    }
    const body = new URLSearchParams({
      api_key: credential.apiKey,
      api_secret: credential.secret,
      access_token: credential.accessToken,
      user: userId,
    });
    const response = await lastValueFrom(
      this.httpService.post<DisqusActionResponse>(
        `${this.disqusBaseUrl}/${path}`,
        body.toString(),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: this.requestTimeoutMs,
        },
      ),
    );
    if (response.data?.code !== 0) {
      throw new Error(
        `Disqus ${path} failed for ${userId}: ${JSON.stringify(response.data?.response)}`,
      );
    }
  }
}
