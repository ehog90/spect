import { TestBed } from '@angular/core/testing';

import { ChartPersistenceService } from './chart-persistence.service';

describe('ChartPersistenceService', () => {
  let service: ChartPersistenceService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ChartPersistenceService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
