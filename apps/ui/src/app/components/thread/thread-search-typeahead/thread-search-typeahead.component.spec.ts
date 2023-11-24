import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ThreadSearchTypeaheadComponent } from './thread-search-typeahead.component';

describe('ThreadSearchTypeaheadComponent', () => {
   let component: ThreadSearchTypeaheadComponent;
   let fixture: ComponentFixture<ThreadSearchTypeaheadComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [ThreadSearchTypeaheadComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ThreadSearchTypeaheadComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
