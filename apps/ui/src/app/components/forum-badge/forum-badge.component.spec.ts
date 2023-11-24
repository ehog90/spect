import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ForumBadgeComponent } from './forum-badge.component';

describe('ForumBadgeComponent', () => {
   let component: ForumBadgeComponent;
   let fixture: ComponentFixture<ForumBadgeComponent>;

   beforeEach(async () => {
      await TestBed.configureTestingModule({
         declarations: [ForumBadgeComponent],
      }).compileComponents();
   });

   beforeEach(() => {
      fixture = TestBed.createComponent(ForumBadgeComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
