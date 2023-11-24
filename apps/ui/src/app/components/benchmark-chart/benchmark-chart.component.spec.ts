import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { BenchmarkChartComponent } from './benchmark-chart.component';

describe('BenchmarkChartComponent', () => {
   let component: BenchmarkChartComponent;
   let fixture: ComponentFixture<BenchmarkChartComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [BenchmarkChartComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(BenchmarkChartComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
