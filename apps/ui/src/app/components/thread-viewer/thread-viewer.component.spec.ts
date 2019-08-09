import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { ThreadViewerComponent } from './thread-viewer.component';

describe('ThreadViewerComponent', () => {
  let component: ThreadViewerComponent;
  let fixture: ComponentFixture<ThreadViewerComponent>;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      declarations: [ ThreadViewerComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ThreadViewerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
