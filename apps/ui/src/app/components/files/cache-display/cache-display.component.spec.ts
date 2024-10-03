import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { CacheDisplayComponent } from './cache-display.component';

describe('CacheDisplayComponent', () => {
   let component: CacheDisplayComponent;
   let fixture: ComponentFixture<CacheDisplayComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         imports: [CacheDisplayComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(CacheDisplayComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
