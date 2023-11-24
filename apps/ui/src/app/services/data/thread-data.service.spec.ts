import { TestBed } from '@angular/core/testing';

import { ThreadDataService } from './thread-data.service';

describe('ThreadDataService', () => {
   beforeEach(() => TestBed.configureTestingModule({}));

   it('should be created', () => {
      const service: ThreadDataService = TestBed.inject(ThreadDataService);
      expect(service).toBeTruthy();
   });
});
