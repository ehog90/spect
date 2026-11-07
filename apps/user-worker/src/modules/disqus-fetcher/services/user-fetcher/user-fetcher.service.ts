import { UserStatus } from '@ehog90/spect-entities/user';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { catchError, lastValueFrom, throwError } from 'rxjs';

import { DisqusUser, DisqusUserResponse } from '../../entities/user.types';

const NOT_FOUND_PATTERN = /Unable to find user/;
const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

class DisqusApiError extends Error {
  constructor(
    message: string,
    // Undefined when no HTTP response was received (network error or timeout).
    readonly httpStatus?: number,
  ) {
    super(message);
  }
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

@Injectable()
export class UserFetcherService {
  private readonly logger = new Logger(UserFetcherService.name);
  private readonly disqusBaseUrl = 'http://disqus.com/api/3.0';
  private readonly requestTimeoutMs = 10_000;
  private readonly maxAttempts = 3;
  private readonly retryBaseDelayMs = 500;
  private readonly genericApiKey =
    process.env.GENERIC_API_KEY ??
    'E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F';

  constructor(private httpService: HttpService) {}

  /**
   * Resolves ['DELETED', null] only when Disqus explicitly reports the user as missing.
   * Throws when the state cannot be determined, so callers never persist a guessed status.
   */
  public async getUserInfo(userId: string): Promise<[UserStatus, DisqusUser]> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.fetchUser(userId);
      } catch (error) {
        if (
          error instanceof DisqusApiError &&
          NOT_FOUND_PATTERN.test(error.message)
        ) {
          return ['DELETED', null];
        }
        if (!this.isRetryable(error) || attempt >= this.maxAttempts) {
          this.logger.warn(
            `❌ Failed to obtain user information for id ${userId} after ${attempt} attempt(s): '${errorMessage(error)}'`,
          );
          throw error;
        }
        const delayMs = this.retryBaseDelayMs * 2 ** (attempt - 1);
        this.logger.warn(
          `🔁 Transient failure for user ${userId} (attempt ${attempt}/${this.maxAttempts}), retrying in ${delayMs} ms: '${errorMessage(error)}'`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  private async fetchUser(userId: string): Promise<[UserStatus, DisqusUser]> {
    const request$ = this.httpService
      .get<DisqusUserResponse>(`${this.disqusBaseUrl}/users/details.json`, {
        params: {
          api_key: this.genericApiKey,
          user: userId,
        },
        timeout: this.requestTimeoutMs,
      })
      .pipe(catchError((error) => throwError(() => this.toApiError(error))));
    const response = await lastValueFrom(request$);

    const body = response.data;
    if (
      body?.code === 0 &&
      typeof body.response === 'object' &&
      body.response
    ) {
      return ['ALIVE', body.response];
    }
    const apiMessage = typeof body?.response === 'string' ? body.response : '';
    throw new DisqusApiError(
      apiMessage || `Unexpected Disqus response (code ${body?.code})`,
      response.status,
    );
  }

  private toApiError(error: any): DisqusApiError {
    const data = error?.response?.data;
    const apiMessage = typeof data?.response === 'string' ? data.response : '';
    return new DisqusApiError(
      apiMessage || errorMessage(error),
      error?.response?.status,
    );
  }

  private isRetryable(error: unknown): boolean {
    if (!(error instanceof DisqusApiError)) {
      return false;
    }
    return (
      error.httpStatus === undefined ||
      RETRYABLE_HTTP_STATUSES.has(error.httpStatus)
    );
  }
}
