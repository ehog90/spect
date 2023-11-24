import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ForumGlyphComponent } from './forum-glyph.component';

describe('ForumGlyphComponent', () => {
   let component: ForumGlyphComponent;
   let fixture: ComponentFixture<ForumGlyphComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [ForumGlyphComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ForumGlyphComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
