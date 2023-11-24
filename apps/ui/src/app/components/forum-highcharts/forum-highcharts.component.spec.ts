import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ForumHighchartsComponent } from './forum-highcharts.component';

describe('ForumHighchartsComponent', () => {
   let component: ForumHighchartsComponent;
   let fixture: ComponentFixture<ForumHighchartsComponent>;

   beforeEach(async () => {
      await TestBed.configureTestingModule({
         declarations: [ForumHighchartsComponent],
      }).compileComponents();
   });

   beforeEach(() => {
      fixture = TestBed.createComponent(ForumHighchartsComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
