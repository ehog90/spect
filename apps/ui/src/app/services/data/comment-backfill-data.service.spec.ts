import { TestBed } from '@angular/core/testing';

import { CommentBackfillDataService } from './comment-backfill-data.service';

describe('CommentBackfillDataService', () => {
   let service: CommentBackfillDataService;

   beforeEach(() => {
      TestBed.configureTestingModule({});
      service = TestBed.inject(CommentBackfillDataService);
   });

   it('should be created', () => {
      expect(service).toBeTruthy();
   });
});
