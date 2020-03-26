import { TestBed } from '@angular/core/testing';

import { ServerSentEventsService } from './server-sent-events.service';

describe('ServerSentEventsService', () => {
   beforeEach(() => TestBed.configureTestingModule({}));

   it('should be created', () => {
      const service: ServerSentEventsService = TestBed.get(ServerSentEventsService);
      expect(service).toBeTruthy();
   });
});
