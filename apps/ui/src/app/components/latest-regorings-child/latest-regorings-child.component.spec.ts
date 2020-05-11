import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { LatestRegoringsChildComponent } from './latest-regorings-child.component';

describe('LatestRegoringsChildComponent', () => {
   let component: LatestRegoringsChildComponent;
   let fixture: ComponentFixture<LatestRegoringsChildComponent>;

   beforeEach(async(() => {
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
