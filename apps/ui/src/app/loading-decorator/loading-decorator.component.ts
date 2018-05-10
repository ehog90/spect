import {Component, Input} from '@angular/core';

@Component({
  selector: 'regor-loading-decorator',
  templateUrl: './loading-decorator.component.html',
  styleUrls: ['./loading-decorator.component.scss']
})
export class LoadingDecoratorComponent {
  @Input()
  public isBusy = false;
  @Input()
  public fullWidth = true;
  @Input()
  public size = 5;
}
