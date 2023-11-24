import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { CommentSearchComponent } from './comment-search.component';

describe('CommentSearchComponent', () => {
   let component: CommentSearchComponent;
   let fixture: ComponentFixture<CommentSearchComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [CommentSearchComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(CommentSearchComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
