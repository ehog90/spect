import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { CommentResultDialogComponent } from './comment-result-dialog.component';

describe('CommentResultDialogComponent', () => {
   let component: CommentResultDialogComponent;
   let fixture: ComponentFixture<CommentResultDialogComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [CommentResultDialogComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(CommentResultDialogComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
