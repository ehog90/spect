import * as Highcharts from 'highcharts';
import { ITheme } from '@app/interfaces';
import { sunTimes } from '@app/utils/sun-times';

// Budapest, since the stats are for a Hungarian forum. Change here to follow another city.
const LOCATION = { lat: 47.4979, lon: 19.0402 };
const SUNRISE_COLOR = '#f5a623';
const SUNSET_COLOR = '#e4572e';

const DAY_MS = 86_400_000;
// Windows up to this long label every day and show sun clock times.
const SHORT_RANGE_DAYS = 7;
const MAX_DAY_LABELS = 10;

const dayFormat = new Intl.DateTimeFormat('hu-HU', { weekday: 'long', month: 'short', day: 'numeric' });
const shortDayFormat = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric' });
const clockFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });

export interface ITimeBands {
   plotBands: Highcharts.XAxisPlotBandsOptions[];
   plotLines: Highcharts.XAxisPlotLinesOptions[];
}

const addDays = (day: Date, offset: number): Date =>
   new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset);
const noonOf = (day: Date): Date => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12);
const startOfDay = (ms: number): Date => {
   const day = new Date(ms);
   day.setHours(0, 0, 0, 0);
   return day;
};

function localDays(fromMs: number, toMs: number): Date[] {
   const days: Date[] = [];
   for (let day = startOfDay(fromMs); day.valueOf() <= toMs; day = addDays(day, 1)) {
      days.push(day);
   }
   return days;
}

function sunTimesOf(day: Date): { sunrise: Date; sunset: Date } {
   return sunTimes(noonOf(day), LOCATION.lat, LOCATION.lon);
}

function dayBoundary(day: Date, color: string, text?: string): Highcharts.XAxisPlotLinesOptions {
   return {
      value: day.valueOf(),
      color,
      width: 1,
      dashStyle: 'Dash',
      zIndex: 1,
      ...(text
         ? {
              label: {
                 text,
                 rotation: 0,
                 align: 'left',
                 verticalAlign: 'top',
                 x: 6,
                 y: 14,
                 style: { color, fontSize: '12px', fontWeight: '600' },
              },
           }
         : {}),
   };
}

// Sits in the row below the day labels, so the two never overlap.
function sunMarker(
   time: Date,
   symbol: string,
   color: string,
   withClock: boolean,
): Highcharts.XAxisPlotLinesOptions {
   return {
      value: time.valueOf(),
      color,
      width: 1,
      zIndex: 1,
      label: {
         text: withClock ? `${symbol} ${clockFormat.format(time)}` : symbol,
         rotation: 0,
         align: 'left',
         verticalAlign: 'top',
         x: 4,
         y: 32,
         style: { color, fontSize: '11px', fontWeight: '600' },
      },
   };
}

/**
 * Local-midnight day boundaries for the window [fromMs, toMs], plus daylight shading and
 * sunrise/sunset markers when `showSun` is set. Longer windows label every nth day and
 * drop the sun clock times so the labels stay readable.
 */
export function buildTimeBands(fromMs: number, toMs: number, colors: ITheme, showSun: boolean): ITimeBands {
   const plotBands: Highcharts.XAxisPlotBandsOptions[] = [];
   const plotLines: Highcharts.XAxisPlotLinesOptions[] = [];
   const dayColor = Highcharts.color(colors.chartMain).setOpacity(0.08).get() as string;
   const boundaryColor = Highcharts.color(colors.chartMain).setOpacity(0.3).get() as string;

   const days = localDays(fromMs, toMs);
   if (!days.length) {
      return { plotBands, plotLines };
   }
   const shortRange = toMs - fromMs <= SHORT_RANGE_DAYS * DAY_MS;
   const labelStride = shortRange ? 1 : Math.ceil(days.length / MAX_DAY_LABELS);
   const dayText = shortRange ? dayFormat : shortDayFormat;

   days.forEach((day, index) => {
      const label = index % labelStride === 0 ? dayText.format(day) : undefined;
      plotLines.push(dayBoundary(day, boundaryColor, label));
      if (showSun) {
         const { sunrise, sunset } = sunTimesOf(day);
         plotBands.push({
            from: sunrise.valueOf(),
            to: sunset.valueOf(),
            color: dayColor,
            zIndex: 0,
         });
         plotLines.push(
            sunMarker(sunrise, '▲', SUNRISE_COLOR, shortRange),
            sunMarker(sunset, '▼', SUNSET_COLOR, shortRange),
         );
      }
   });

   return { plotBands, plotLines };
}
