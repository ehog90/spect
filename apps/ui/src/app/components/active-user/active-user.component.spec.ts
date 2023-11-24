import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ActiveUserComponent } from './active-user.component';

describe('ActiveUserComponent', () => {
   let component: ActiveUserComponent;
   let fixture: ComponentFixture<ActiveUserComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [ActiveUserComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ActiveUserComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
