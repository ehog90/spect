import { Directive, ElementRef, HostListener, OnInit, output, inject } from '@angular/core';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { debounceTime, Subject } from 'rxjs';

@UntilDestroy()
@Directive({
   selector: 'input[regorInputThrottle]',
   standalone: true,
})
export class InputThrottleDirective implements OnInit {
   private readonly elementRef = inject<ElementRef<HTMLInputElement>>(ElementRef);

   private throttleSubject = new Subject<string>();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);
   constructor() {}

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
