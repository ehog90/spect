import { Directive, ElementRef, HostListener, OnInit, output } from '@angular/core';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { debounceTime, Subject } from 'rxjs';

@UntilDestroy()
@Directive({
   selector: 'input[regorInputThrottle]',
   standalone: true,
})
export class InputThrottleDirective implements OnInit {
   private throttleSubject = new Subject<string>();
   constructor(private readonly elementRef: ElementRef<HTMLInputElement>) {}

   @HostListener('keyup', ['$event']) public onKeyUp(_: KeyboardEvent) {
      this.throttleSubject.next(this.elementRef.nativeElement.value);
   }

   @HostListener('search', ['$event']) public onClear(_) {
      this.throttleSubject.next(this.elementRef.nativeElement.value);
   }

   public onValueChanged = output<string>();

   public ngOnInit(): void {
      this.throttleSubject
         .pipe(untilDestroyed(this), debounceTime(300))
         .subscribe((value) => this.onValueChanged.emit(value));
   }
}
