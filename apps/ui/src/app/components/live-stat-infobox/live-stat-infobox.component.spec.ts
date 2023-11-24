import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LiveStatInfoboxComponent } from './live-stat-infobox.component';

describe('LiveStatInfoboxComponent', () => {
   let component: LiveStatInfoboxComponent;
   let fixture: ComponentFixture<LiveStatInfoboxComponent>;

   beforeEach(async () => {
      await TestBed.configureTestingModule({
         declarations: [LiveStatInfoboxComponent],
      }).compileComponents();
   });

   beforeEach(() => {
      fixture = TestBed.createComponent(LiveStatInfoboxComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
