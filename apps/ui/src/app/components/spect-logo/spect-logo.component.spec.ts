import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { SpectLogoComponent } from './spect-logo.component';

describe('SpectLogoComponent', () => {
   let component: SpectLogoComponent;
   let fixture: ComponentFixture<SpectLogoComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [SpectLogoComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(SpectLogoComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
