import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { LatestRegoringsChildComponent } from './latest-regorings-child.component';

describe('LatestRegoringsChildComponent', () => {
   let component: LatestRegoringsChildComponent;
   let fixture: ComponentFixture<LatestRegoringsChildComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [LatestRegoringsChildComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(LatestRegoringsChildComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
