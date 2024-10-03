import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { TopCommentsComponent } from './top-comments.component';

describe('TopCommentsComponent', () => {
   let component: TopCommentsComponent;
   let fixture: ComponentFixture<TopCommentsComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         imports: [TopCommentsComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(TopCommentsComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
