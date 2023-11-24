import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { LatestRegoringsComponent } from './latest-regorings.component';

describe('LatestRegoringsComponent', () => {
   let component: LatestRegoringsComponent;
   let fixture: ComponentFixture<LatestRegoringsComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [LatestRegoringsComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(LatestRegoringsComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
