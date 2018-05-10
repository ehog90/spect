import { Injectable } from '@angular/core';
import {BackendService} from './backend.service';

@Injectable()
export class CacheService {

  constructor(private backendService: BackendService) {
  }
}
