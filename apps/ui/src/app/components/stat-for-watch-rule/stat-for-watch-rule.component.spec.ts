import { async, ComponentFixture, TestBed } from '@angular/core/testing';

import { StatForWatchRuleComponent } from './stat-for-watch-rule.component';

describe('StatForWatchRuleComponent', () => {
  let component: StatForWatchRuleComponent;
  let fixture: ComponentFixture<StatForWatchRuleComponent>;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      declarations: [ StatForWatchRuleComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(StatForWatchRuleComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
