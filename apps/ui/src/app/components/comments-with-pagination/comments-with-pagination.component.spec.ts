import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { CommentsWithPaginationComponent } from './comments-with-pagination.component';

describe('CommentsWithPaginationComponent', () => {
   let component: CommentsWithPaginationComponent;
   let fixture: ComponentFixture<CommentsWithPaginationComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [CommentsWithPaginationComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(CommentsWithPaginationComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
