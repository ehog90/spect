import { Injectable } from '@nestjs/common';
import { resolve } from 'dns';

@Injectable()
export class InternetTestService {
  constructor() {}

  public async testInternetConnection(): Promise<boolean> {
    return new Promise((pResolve, _) => {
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
