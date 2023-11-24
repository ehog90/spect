import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ForumEditorDialogComponent } from './forum-editor-dialog.component';

describe('ForumEditorDialogComponent', () => {
   let component: ForumEditorDialogComponent;
   let fixture: ComponentFixture<ForumEditorDialogComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [ForumEditorDialogComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ForumEditorDialogComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
