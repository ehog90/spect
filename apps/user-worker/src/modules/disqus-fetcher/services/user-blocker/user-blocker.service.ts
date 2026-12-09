import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lastValueFrom } from 'rxjs';

type DisqusCredential = {
  apiKey: string;
  accessToken: string;
  secret: string;
};

type DisqusActionResponse = { code: number; response: unknown };

@Injectable()
export class UserBlockerService {
  private readonly logger = new Logger(UserBlockerService.name);
  private readonly disqusBaseUrl = 'http://disqus.com/api/3.0';
  private readonly requestTimeoutMs = 30_000;

  constructor(private readonly httpService: HttpService) {}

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
    const credential = this.loadCredential();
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

  private loadCredential(): DisqusCredential {
    const credential = JSON.parse(
      readFileSync(
        join(process.cwd(), 'src/config/disqus-credential.json'),
        'utf8',
      ),
    ) as Partial<DisqusCredential>;
    const { apiKey, accessToken, secret } = credential;
    if (!apiKey || !accessToken || !secret) {
      throw new Error('Incomplete Disqus credential in disqus-credential.json');
    }
    return { apiKey, accessToken, secret };
  }
}
