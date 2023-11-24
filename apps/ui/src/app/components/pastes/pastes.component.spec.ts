import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { PastesComponent } from './pastes.component';

describe('PastesComponent', () => {
   let component: PastesComponent;
   let fixture: ComponentFixture<PastesComponent>;

   beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
         declarations: [PastesComponent],
      }).compileComponents();
   }));

   beforeEach(() => {
      fixture = TestBed.createComponent(PastesComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
   });

   it('should create', () => {
      expect(component).toBeTruthy();
   });
});
