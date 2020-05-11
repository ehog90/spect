import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { CommentVoteViewComponent } from './comment-vote-view.component';

describe('CommentVoteViewComponent', () => {
   let component: CommentVoteViewComponent;
   let fixture: ComponentFixture<CommentVoteViewComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [CommentVoteViewComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(CommentVoteViewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
