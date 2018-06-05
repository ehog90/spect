import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { MediaImageContainerComponent } from './media-image-container.component';

describe('MediaImageContainerComponent', () => {
  let component: MediaImageContainerComponent;
  let fixture: ComponentFixture<MediaImageContainerComponent>;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      declarations: [ MediaImageContainerComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(MediaImageContainerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
