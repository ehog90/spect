import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { RoundedButtonFontawesomeComponent } from './rounded-button-fontawesome.component';

describe('RoundedButtonFontawesomeComponent', () => {
   let component: RoundedButtonFontawesomeComponent;
   let fixture: ComponentFixture<RoundedButtonFontawesomeComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [RoundedButtonFontawesomeComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(RoundedButtonFontawesomeComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
