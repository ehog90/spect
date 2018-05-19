import { TestBed, inject } from '@angular/core/testing';

import { WatchedEntityHelperService } from './watched-entity-helper.service';

describe('WatchedEntityHelperService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [WatchedEntityHelperService]
    });
  });

  it('should be created', inject([WatchedEntityHelperService], (service: WatchedEntityHelperService) => {
    expect(service).toBeTruthy();
  }));
});
