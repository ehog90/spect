import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { CommentSearchResultsComponent } from './comment-search-results.component';

describe('CommentSearchResultsComponent', () => {
   let component: CommentSearchResultsComponent;
   let fixture: ComponentFixture<CommentSearchResultsComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [CommentSearchResultsComponent]
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(CommentSearchResultsComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
