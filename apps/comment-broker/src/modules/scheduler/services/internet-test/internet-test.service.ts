import { Injectable } from '@nestjs/common';
import { resolve } from 'dns';

@Injectable()
export class InternetTestService {
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  constructor() {}

  public async testInternetConnection(): Promise<boolean> {
    return new Promise((pResolve) => {
      resolve('www.google.com', (err) => {
        if (err) {
          pResolve(false);
        } else {
          pResolve(true);
        }
      });
    });
  }
}
