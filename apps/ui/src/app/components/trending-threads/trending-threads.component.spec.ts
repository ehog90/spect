import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { TrendingThreadsComponent } from './trending-threads.component';

describe('TrendingThreadsComponent', () => {
  let component: TrendingThreadsComponent;
  let fixture: ComponentFixture<TrendingThreadsComponent>;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      declarations: [ TrendingThreadsComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(TrendingThreadsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
