import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { HeatmapComponent } from './heatmap.component';

describe('HeatmapComponent', () => {
   let component: HeatmapComponent;
   let fixture: ComponentFixture<HeatmapComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         imports: [HeatmapComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(HeatmapComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
