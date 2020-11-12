import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { WatchRuleComponent } from './watch-rule.component';

describe('WatchRuleComponent', () => {
   let component: WatchRuleComponent;
   let fixture: ComponentFixture<WatchRuleComponent>;

   beforeEach(
      waitForAsync(() => {
         TestBed.configureTestingModule({
            declarations: [WatchRuleComponent],
         }).compileComponents();
      })
   );

   beforeEach(() => {
      fixture = TestBed.createComponent(WatchRuleComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
