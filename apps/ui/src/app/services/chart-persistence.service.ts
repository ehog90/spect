import { Injectable } from '@angular/core';
import { IWatchedForum } from '@app/interfaces';
import { ChartType } from '@app/types';
import { LocalStorage } from 'ngx-webstorage';
import { ReplaySubject } from 'rxjs';

@Injectable({
   providedIn: 'root',
})
export class ChartPersistenceService {
   // #region Properties (8)

   @LocalStorage()
   private _chartHours: number;
   @LocalStorage()
   private _chartType: ChartType;
   @LocalStorage()
   private _hiddenForums: IWatchedForum[];
   @LocalStorage()
   private _resolution: number;

   public readonly chartHoursChanged = new ReplaySubject<number>(1);
   public readonly chartTypeChanged = new ReplaySubject<ChartType>(1);
   public readonly hiddenForumsChanged = new ReplaySubject<IWatchedForum[]>(1);
   public readonly resolutionChanged = new ReplaySubject<number>(1);

   // #endregion Properties (8)

   // #region Constructors (1)

   constructor() {
      if (!this.chartType) {
         this.chartType = ChartType.Line;
      }
      if (!this.chartHours) {
         this.chartHours = 24;
      }
      if (!this.hiddenForums) {
         this.hiddenForums = [];
      }
      if (!this.resolution) {
         this.resolution = 30;
      }
   }

   // #endregion Constructors (1)

   // #region Public Accessors (8)

   public get chartHours() {
      return this._chartHours;
   }

   public set chartHours(v: number) {
      if (v != this._chartHours) {
         this.chartHoursChanged.next(v);
      }
      this._chartHours = v;
   }

   public get chartType() {
      return this._chartType;
   }

   public set chartType(v: ChartType) {
      if (v != this._chartType) {
         this.chartTypeChanged.next(v);
      }
      this._chartType = v;
   }

   public get hiddenForums() {
      return this._hiddenForums;
   }

   public set hiddenForums(v: IWatchedForum[]) {
      if (v != this._hiddenForums) {
         this.hiddenForumsChanged.next(v);
      }
      this._hiddenForums = v;
   }

   public get resolution() {
      return this._resolution;
   }

   public set resolution(v: number) {
      if (v != this._resolution) {
         this.resolutionChanged.next(v);
      }
      this._resolution = v;
   }

   // #endregion Public Accessors (8)
}
