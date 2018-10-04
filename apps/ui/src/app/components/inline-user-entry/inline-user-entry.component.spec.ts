import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { InlineUserEntryComponent } from './inline-user-entry.component';

describe('InlineUserEntryComponent', () => {
  let component: InlineUserEntryComponent;
  let fixture: ComponentFixture<InlineUserEntryComponent>;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      declarations: [ InlineUserEntryComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(InlineUserEntryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
