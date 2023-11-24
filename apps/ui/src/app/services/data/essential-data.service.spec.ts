import { TestBed } from '@angular/core/testing';

import { EssentialDataService } from './essential-data.service';

describe('EssentialDataService', () => {
   beforeEach(() => TestBed.configureTestingModule({}));

   it('should be created', () => {
      const service: EssentialDataService = TestBed.inject(EssentialDataService);
      expect(service).toBeTruthy();
   });
});
