import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { CacheDisplayComponent } from './cache-display.component';

describe('CacheDisplayComponent', () => {
   let component: CacheDisplayComponent;
   let fixture: ComponentFixture<CacheDisplayComponent>;

   beforeEach(async(() => {
      TestBed.configureTestingModule({
         declarations: [CacheDisplayComponent],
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
