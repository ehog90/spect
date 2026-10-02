import { Injectable } from '@nestjs/common';
import { resolve } from 'dns';

@Injectable()
export class InternetTestService {
  private readonly timeoutMs = 5_000;

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  constructor() {}

  public async testInternetConnection(): Promise<boolean> {
    return new Promise((pResolve) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        pResolve(false);
      }, this.timeoutMs);

      resolve('www.google.com', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        pResolve(!err);
      });
    });
  }
}
