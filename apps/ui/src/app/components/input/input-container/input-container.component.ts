import { Component, OnInit } from '@angular/core';

@Component({
   selector: 'regor-input-container',
   template: ` <div class="input-group"></div> `,
   styleUrls: ['./input-container.component.scss'],
   standalone: true,
})
export class InputContainerComponent implements OnInit {
   constructor() {}

   public ngOnInit(): void {}
}
