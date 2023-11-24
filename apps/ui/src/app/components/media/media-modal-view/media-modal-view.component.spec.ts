import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { MediaModalViewComponent } from './media-modal-view.component';

describe('MediaModalViewComponent', () => {
   let component: MediaModalViewComponent;
   let fixture: ComponentFixture<MediaModalViewComponent>;

   beforeEach(waitForAsync(() => {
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
