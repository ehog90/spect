import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { UserSearchTypeaheadComponent } from './user-search-typeahead.component';

describe('UserSearchTypeaheadComponent', () => {
   let component: UserSearchTypeaheadComponent;
   let fixture: ComponentFixture<UserSearchTypeaheadComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [UserSearchTypeaheadComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(UserSearchTypeaheadComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
