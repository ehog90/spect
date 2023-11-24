import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { WatchSettingsComponent } from './watch-settings.component';

describe('WatchSettingsComponent', () => {
   let component: WatchSettingsComponent;
   let fixture: ComponentFixture<WatchSettingsComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [WatchSettingsComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(WatchSettingsComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
