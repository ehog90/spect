import { Component, Input, OnInit } from '@angular/core';
import { accordionAnimations } from '@constants/animations';


@Component({
  selector: 'regor-accordion',
  templateUrl: './accordion.component.html',
  styleUrls: ['./accordion.component.scss'],
  animations: accordionAnimations(200),
})
export class AccordionComponent implements OnInit {
  @Input() public title: string;
  @Input() public icon: string;
  @Input() public expanded = false;
  @Input() public footer: 'none' | 'fixed' | 'collapsable' = 'collapsable';
  @Input() public isTextPrimary = false;

  constructor() {
  }

  public ngOnInit() {
  }

}
