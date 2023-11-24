import { ComponentFixture, TestBed } from '@angular/core/testing';

import { VoteGlyphComponent } from './vote-glyph.component';

describe('VoteGlyphComponent', () => {
   let component: VoteGlyphComponent;
   let fixture: ComponentFixture<VoteGlyphComponent>;

   beforeEach(async () => {
      await TestBed.configureTestingModule({
         declarations: [VoteGlyphComponent],
      }).compileComponents();
   });

   beforeEach(() => {
      fixture = TestBed.createComponent(VoteGlyphComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
