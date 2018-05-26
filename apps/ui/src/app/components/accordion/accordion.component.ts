import {Component, Input, OnInit} from '@angular/core';
import {accordionAnimations} from '../../constants/animations';

@Component({
  selector: 'regor-accordion',
  templateUrl: './accordion.component.html',
  styleUrls: ['./accordion.component.scss'],
  animations: accordionAnimations(200),
})
export class AccordionComponent implements OnInit {
  @Input() title: string;
  @Input() icon: string;
  @Input() expanded = false;
  @Input() footer: 'none' | 'fixed' | 'collapsable' = 'collapsable';

  constructor() {
  }

  ngOnInit() {
  }

}
