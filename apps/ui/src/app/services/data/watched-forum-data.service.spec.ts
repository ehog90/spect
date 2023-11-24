import { TestBed } from '@angular/core/testing';

import { WatchedForumDataService } from './watched-forum-data.service';

describe('WatchedForumDataService', () => {
   let service: WatchedForumDataService;

   beforeEach(() => {
      TestBed.configureTestingModule({});
      service = TestBed.inject(WatchedForumDataService);
   });

   it('should be created', () => {
      expect(service).toBeTruthy();
   });
});
