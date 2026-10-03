import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LiveIconFlowComponent } from './live-icon-flow.component';

describe('LiveIconFlowComponent', () => {
   let component: LiveIconFlowComponent;
   let fixture: ComponentFixture<LiveIconFlowComponent>;

   beforeEach(async () => {
      await TestBed.configureTestingModule({
         imports: [LiveIconFlowComponent],
      }).compileComponents();
   });

   beforeEach(() => {
      fixture = TestBed.createComponent(LiveIconFlowComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
