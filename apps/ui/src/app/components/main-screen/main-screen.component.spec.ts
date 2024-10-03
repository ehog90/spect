import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { MainScreenComponent } from './main-screen.component';

describe('MainScreenComponent', () => {
   let component: MainScreenComponent;
   let fixture: ComponentFixture<MainScreenComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         imports: [MainScreenComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(MainScreenComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
