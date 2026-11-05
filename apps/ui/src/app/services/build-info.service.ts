import { Injectable } from '@angular/core';
import { BUILD_INFO } from '@constants/build-info.const';

export type BuildInfo = typeof BUILD_INFO;

@Injectable({
  providedIn: 'root',
})
export class BuildInfoService {
  getBuildInfo(): BuildInfo {
    return BUILD_INFO;
  }
}
