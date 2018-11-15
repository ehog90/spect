import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { BulkLabelEditorComponent } from './bulk-label-editor.component';

describe('BulkLabelEditorComponent', () => {
  let component: BulkLabelEditorComponent;
  let fixture: ComponentFixture<BulkLabelEditorComponent>;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      declarations: [ BulkLabelEditorComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(BulkLabelEditorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
