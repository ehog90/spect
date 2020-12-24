import { TestBed } from '@angular/core/testing';

import { WatchRuleDataService } from './watch-rule-data.service';

describe('WatchRuleDataService', () => {
  let service: WatchRuleDataService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(WatchRuleDataService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
