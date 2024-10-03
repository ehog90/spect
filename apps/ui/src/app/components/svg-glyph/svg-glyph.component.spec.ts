import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SvgGlyphComponent } from './svg-glyph.component';

describe('SvgGlyphComponent', () => {
   let component: SvgGlyphComponent;
   let fixture: ComponentFixture<SvgGlyphComponent>;

   beforeEach(() => {
      TestBed.configureTestingModule({
         imports: [SvgGlyphComponent],
      });
      fixture = TestBed.createComponent(SvgGlyphComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
