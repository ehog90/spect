import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { CommentsForWatchRuleComponent } from './comments-for-watch-rule.component';

describe('CommentsForWatchRuleComponent', () => {
   let component: CommentsForWatchRuleComponent;
   let fixture: ComponentFixture<CommentsForWatchRuleComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [CommentsForWatchRuleComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(CommentsForWatchRuleComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
