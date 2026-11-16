import { ChartTooltipRow } from '@app/types/chart.type';
import * as Highcharts from 'highcharts';

export const CHART_FONT_FAMILY = 'manrope, sans-serif';

/** Viewports at or below this width (px) get the compact chart layout. */
export const CHART_MOBILE_MAX_WIDTH = 520;

const axisDateFormat = new Intl.DateTimeFormat('hu-HU', { year: '2-digit', month: 'short', day: 'numeric' });
const tooltipTimeFormat = new Intl.DateTimeFormat('hu-HU', {
   year: 'numeric',
   month: 'long',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});

export const formatAxisDate = (time: number): string => axisDateFormat.format(new Date(time));
export const formatTooltipTime = (time: number): string => tooltipTimeFormat.format(new Date(time));

/** Replaces the English Highcharts UI strings (zoom button, empty state, month names). */
export const HU_CHART_LANG: Highcharts.LangOptions = {
   resetZoom: 'Nagyítás visszaállítása',
   resetZoomTitle: 'Nagyítás visszaállítása 1:1 arányra',
   noData: 'Nincs megjeleníthető adat',
   loading: 'Betöltés…',
   months: [
      'január',
      'február',
      'március',
      'április',
      'május',
      'június',
      'július',
      'augusztus',
      'szeptember',
      'október',
      'november',
      'december',
   ],
   shortMonths: [
      'jan.',
      'febr.',
      'márc.',
      'ápr.',
      'máj.',
      'jún.',
      'júl.',
      'aug.',
      'szept.',
      'okt.',
      'nov.',
      'dec.',
   ],
   weekdays: ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'],
   shortWeekdays: ['V', 'H', 'K', 'Sze', 'Cs', 'P', 'Szo'],
   decimalPoint: ',',
   thousandsSep: '\u00a0',
   numericSymbols: ['e', 'M', 'Mrd', 'B'],
};

export function escapeHtml(value: string): string {
   return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
}

let colorProbe: CanvasRenderingContext2D | null | undefined;

/** Resolves any CSS color (hsl, `rgb(r g b)`, named...) to hex/rgba, which Highcharts can add alpha to. */
function toParsableColor(color: string): string {
   colorProbe ??= document.createElement('canvas').getContext('2d');
   if (!colorProbe) {
      return color;
   }
   colorProbe.fillStyle = '#000000';
   colorProbe.fillStyle = color;
   return colorProbe.fillStyle;
}

/** Vertical gradient from `topOpacity` at the line to fully transparent at the baseline. */
export function areaGradient(color: string, topOpacity: number): Highcharts.GradientColorObject {
   const parsable = toParsableColor(color);
   const top = Highcharts.color(parsable).setOpacity(topOpacity).get('rgba') as string;
   const bottom = Highcharts.color(parsable).setOpacity(0).get('rgba') as string;
   return {
      linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
      stops: [
         [0, top],
         [1, bottom],
      ],
   };
}

/** Touch screens keep one-finger drags for scrubbing the tooltip, so only pinching zooms there. */
export function chartZooming(): Highcharts.ChartZoomingOptions {
   const touchOnly = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
   return touchOnly ? { pinchType: 'x' } : { type: 'x', pinchType: 'x' };
}

/** Glass-like tooltip card: title line, one row per series and an optional footer. */
export function renderTooltipCard(
   title: string,
   rows: ChartTooltipRow[],
   textColor: string,
   footer?: string,
): string {
   const rowsHtml = rows
      .map(
         (row) => `<div style="display:flex;align-items:center;gap:8px;margin:5px 0">
   <span style="flex:none;width:8px;height:8px;border-radius:3px;background:${escapeHtml(row.color)}"></span>
   <span style="flex:1;min-width:0;opacity:0.85;white-space:normal;overflow-wrap:anywhere">${escapeHtml(row.label)}</span>
   <span style="flex:none;white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:700">${escapeHtml(row.value)}</span>
</div>`,
      )
      .join('');
   const footerHtml = footer
      ? `<div style="opacity:0.65;font-size:0.72rem;margin-top:8px;padding-top:6px;border-top:1px solid rgba(128,128,128,0.25)">${escapeHtml(footer)}</div>`
      : '';

   // Highcharts measures the label once and gives it a nowrap box; a fixed width (instead of content-sized)
   // keeps the measurement independent of font fallback, which is what made iOS Safari text spill out of the card.
   return `<div style="box-sizing:border-box;width:min(240px,calc(100vw - 56px));padding:10px 14px;white-space:normal;overflow-wrap:anywhere;-webkit-text-size-adjust:100%;color:${textColor};font:600 0.8rem ${CHART_FONT_FAMILY}">
   <div style="opacity:0.65;font-size:0.72rem;margin-bottom:6px">${escapeHtml(title)}</div>
   ${rowsHtml}
   ${footerHtml}
</div>`;
}

/**
 * Highcharts options shared by the area charts: no chrome, faint gridlines, a rounded legend swatch,
 * a rounded tooltip, Hungarian UI strings and a compact layout on narrow screens.
 * `mobileOverrides` is merged into the compact layout rule (e.g. to hide secondary axes).
 */
export function baseAreaChartOptions(
   mainColor: string,
   tooltipBackground: string,
   mobileOverrides: Highcharts.Options = {},
): Highcharts.Options {
   const labelStyle = { color: mainColor, fontSize: '11px', opacity: 0.75 };

   return {
      lang: HU_CHART_LANG,
      time: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      chart: {
         backgroundColor: 'transparent',
         animation: false,
         spacing: [8, 8, 8, 4],
         style: { fontFamily: CHART_FONT_FAMILY },
         zooming: chartZooming(),
         resetZoomButton: {
            theme: {
               fill: 'transparent',
               stroke: mainColor,
               r: 14,
               style: { color: mainColor, fontSize: '11px', fontWeight: '600' },
               states: { hover: { fill: mainColor, style: { color: tooltipBackground } } },
            },
         },
      },
      title: { text: '' },
      legend: {
         align: 'left',
         itemDistance: 18,
         symbolRadius: 4,
         symbolHeight: 8,
         symbolWidth: 8,
         itemStyle: { font: `600 0.78rem ${CHART_FONT_FAMILY}`, color: mainColor },
         itemHoverStyle: { color: mainColor },
         itemHiddenStyle: { color: mainColor, opacity: 0.35 },
      },
      xAxis: {
         type: 'datetime',
         lineColor: 'transparent',
         tickLength: 0,
         gridLineWidth: 0,
         crosshair: { width: 1, color: 'rgba(128, 128, 128, 0.4)', dashStyle: 'Solid' },
         labels: {
            style: labelStyle,
            formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
               return formatAxisDate(Number(this.value));
            },
         },
      },
      tooltip: {
         shared: true,
         useHTML: true,
         padding: 0,
         borderRadius: 14,
         borderWidth: 1,
         borderColor: 'rgba(128, 128, 128, 0.25)',
         backgroundColor: tooltipBackground,
         shadow: { color: 'rgba(0, 0, 0, 0.3)', offsetY: 6, width: 24, opacity: 0.15 },
      },
      plotOptions: {
         series: {
            animation: false,
            lineWidth: 2,
            marker: { enabled: false, radius: 3, states: { hover: { enabled: true, radius: 5 } } },
            states: { inactive: { opacity: 0.7 } },
         },
         areaspline: { threshold: null },
      },
      responsive: {
         rules: [
            {
               condition: { maxWidth: CHART_MOBILE_MAX_WIDTH },
               chartOptions: Highcharts.merge(
                  {
                     chart: { spacing: [6, 4, 4, 0] },
                     legend: {
                        align: 'center',
                        itemDistance: 12,
                        itemStyle: { font: `600 0.72rem ${CHART_FONT_FAMILY}`, color: mainColor },
                     },
                     xAxis: {
                        tickPixelInterval: 80,
                        labels: { style: { ...labelStyle, fontSize: '10px' } },
                     },
                  },
                  mobileOverrides,
               ),
            },
         ],
      },
      credits: { enabled: false },
   };
}

/** Line with a soft gradient fill. Only the newest point gets a marker, so the line stays clean. */
export function areaSeries(
   options: Omit<Highcharts.SeriesAreasplineOptions, 'type' | 'fillColor'> & {
      id: string;
      color: string;
      fillOpacity: number;
   },
): Highcharts.SeriesAreasplineOptions {
   const { fillOpacity, ...rest } = options;
   const data = (rest.data ?? []) as Highcharts.PointOptionsObject[];
   const lastIndex = data.map((point) => point.y != null).lastIndexOf(true);

   return {
      type: 'areaspline',
      lineWidth: 2,
      fillColor: areaGradient(options.color, fillOpacity),
      ...rest,
      data: data.map((point, index) =>
         index === lastIndex ? { ...point, marker: { enabled: true, radius: 4 } } : point,
      ),
   };
}
