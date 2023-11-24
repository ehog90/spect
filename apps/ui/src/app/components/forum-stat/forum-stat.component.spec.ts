import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ForumStatComponent } from './forum-stat.component';

describe('ForumStatComponent', () => {
   let component: ForumStatComponent;
   let fixture: ComponentFixture<ForumStatComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [ForumStatComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ForumStatComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
