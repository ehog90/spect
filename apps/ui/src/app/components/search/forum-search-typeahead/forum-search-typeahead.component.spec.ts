import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { ForumSearchTypeaheadComponent } from './forum-search-typeahead.component';

describe('ForumSearchTypeaheadComponent', () => {
   let component: ForumSearchTypeaheadComponent;
   let fixture: ComponentFixture<ForumSearchTypeaheadComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [ForumSearchTypeaheadComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ForumSearchTypeaheadComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
