import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { ForumStatComponent } from './forum-stat.component';

describe('ForumStatComponent', () => {
   let component: ForumStatComponent;
   let fixture: ComponentFixture<ForumStatComponent>;

   beforeEach(async(() => {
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
