import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { LastActiveUsersComponent } from './last-active-users.component';

describe('LastActiveUsersComponent', () => {
   let component: LastActiveUsersComponent;
   let fixture: ComponentFixture<LastActiveUsersComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [LastActiveUsersComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(LastActiveUsersComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
