import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ThreadViewComponent } from './thread-view.component';

describe('ThreadViewComponent', () => {
   let component: ThreadViewComponent;
   let fixture: ComponentFixture<ThreadViewComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [ThreadViewComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ThreadViewComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
