import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { LiveCommentFlowComponent } from './live-comment-flow.component';

describe('LiveCommentFlowComponent', () => {
   let component: LiveCommentFlowComponent;
   let fixture: ComponentFixture<LiveCommentFlowComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         imports: [LiveCommentFlowComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(LiveCommentFlowComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
