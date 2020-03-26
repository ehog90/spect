import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { ForumSelectorComponent } from './forum-selector.component';

describe('ForumSelectorComponent', () => {
   let component: ForumSelectorComponent;
   let fixture: ComponentFixture<ForumSelectorComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [ForumSelectorComponent]
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(ForumSelectorComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
