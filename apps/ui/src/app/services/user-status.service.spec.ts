import { inject, TestBed } from '@angular/core/testing';

import { UserStatusService } from './user-status.service';

describe('UserStatusService', () => {
   beforeEach(() => {
      TestBed.configureTestingModule({
         providers: [UserStatusService],
      });
   });

   it('should be created', inject([UserStatusService], (service: UserStatusService) => {
      expect(service).toBeTruthy();
   }));
});
