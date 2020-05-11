import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { CommentsWithPaginationComponent } from './comments-with-pagination.component';

describe('CommentsWithPaginationComponent', () => {
   let component: CommentsWithPaginationComponent;
   let fixture: ComponentFixture<CommentsWithPaginationComponent>;

   beforeEach(async(() => {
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
