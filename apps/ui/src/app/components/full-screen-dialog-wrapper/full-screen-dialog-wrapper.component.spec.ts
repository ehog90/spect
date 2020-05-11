import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { FullScreenDialogWrapperComponent } from './full-screen-dialog-wrapper';

describe('FileDialogWrapperComponent', () => {
   let component: FullScreenDialogWrapperComponent;
   let fixture: ComponentFixture<FullScreenDialogWrapperComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [FullScreenDialogWrapperComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(FullScreenDialogWrapperComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
