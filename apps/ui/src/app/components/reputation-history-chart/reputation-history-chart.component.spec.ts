import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { ReputationHistoryChartComponent } from './reputation-history-chart.component';

describe('ReputationHistoryChartComponent', () => {
  let component: ReputationHistoryChartComponent;
  let fixture: ComponentFixture<ReputationHistoryChartComponent>;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      declarations: [ ReputationHistoryChartComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ReputationHistoryChartComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
