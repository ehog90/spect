import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ThreadResultComponent } from './thread-result.component';

describe('ThreadResultComponent', () => {
   let component: ThreadResultComponent;
   let fixture: ComponentFixture<ThreadResultComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [ThreadResultComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ThreadResultComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
