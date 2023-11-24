import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { MediaViewComponent } from './media-view.component';

describe('MediaViewComponent', () => {
   let component: MediaViewComponent;
   let fixture: ComponentFixture<MediaViewComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [MediaViewComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(MediaViewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
