import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { LastByUserComponent } from './last-by-user.component';

describe('LastByUserComponent', () => {
   let component: LastByUserComponent;
   let fixture: ComponentFixture<LastByUserComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [LastByUserComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(LastByUserComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
