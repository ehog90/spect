import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { MediaModalViewComponent } from './media-modal-view.component';

describe('MediaModalViewComponent', () => {
   let component: MediaModalViewComponent;
   let fixture: ComponentFixture<MediaModalViewComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [MediaModalViewComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(MediaModalViewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
