import { Component, DestroyRef, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ChartModule, Chart } from 'angular-highcharts';
import * as Highcharts from 'highcharts';
import { ContainerMetricsMessage } from '@app/types/live.type';
import { AngularChartOptions } from '@app/types/chart.type';
import { LiveDataService } from '@services/live-data.service';
import { ThemeService } from '@services/theme.service';

// ── Types ─────────────────────────────────────────────────────────────────────

type PrevSample = { rx: number; tx: number; br: number; bw: number; ts: number };

type ContainerRate = {
   netRxBytesPerSec: number;
   netTxBytesPerSec: number;
   blockReadBytesPerSec: number;
   blockWriteBytesPerSec: number;
};

type EnrichedContainer = {
   key: string;
   m: ContainerMetricsMessage;
   rates: ContainerRate | null;
};

type ServiceGroup = {
   serviceName: string;
   replicas: EnrichedContainer[];
};

type Severity = 'ok' | 'warn' | 'crit';

// ── Constants ─────────────────────────────────────────────────────────────────

const SERVICE_COLORS = ['#4dabf7', '#b197fc', '#f59e0b', '#20c997', '#ff6b6b', '#94d82d', '#ff922b', '#ffd43b'];

function serviceColor(name: string): string {
   let h = 0;
   for (let i = 0; i < name.length; i++) h = (Math.imul(h, 31) + name.charCodeAt(i)) | 0;
   return SERVICE_COLORS[Math.abs(h) % SERVICE_COLORS.length];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function bytesLabel(bytes: number): string {
   if (bytes === 0) return '0 B';
   const units = ['B', 'KB', 'MB', 'GB', 'TB'];
   const i = Math.min(4, Math.floor(Math.log2(bytes) / 10));
   const v = bytes / (1 << (i * 10));
   return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

function bpsLabel(bps: number): string {
   return `${bytesLabel(Math.round(bps))}/s`;
}

// ── Component ─────────────────────────────────────────────────────────────────

@Component({
   selector: 'regor-container-metrics-page',
   template: `
      <div class="cm">
         <div class="cm-header">
            <h2 class="cm-title">Konténer metrikák</h2>
            <span class="cm-live-pill" [class.cm-live-pill--on]="liveDataService.connected()">
               <span class="cm-live-dot"></span>
               {{ liveDataService.connected() ? 'Élő' : 'Nincs kapcsolat' }}
            </span>
         </div>

         @if (serviceGroups().length > 0) {
            <!-- Summary stat tiles -->
            <div class="cm-stats">
               <div class="cm-stat">
                  <span class="cm-stat-value">{{ summary().containers }}</span>
                  <span class="cm-stat-label">Konténer</span>
               </div>
               <div class="cm-stat">
                  <span class="cm-stat-value">{{ summary().services }}</span>
                  <span class="cm-stat-label">Szolgáltatás</span>
               </div>
               <div class="cm-stat"
                  [class.cm-stat--warn]="summary().avgCpu >= 50 && summary().avgCpu < 80"
                  [class.cm-stat--crit]="summary().avgCpu >= 80"
               >
                  <span class="cm-stat-value">{{ summary().avgCpu.toFixed(1) }}%</span>
                  <span class="cm-stat-label">⌀ CPU</span>
               </div>
               <div class="cm-stat">
                  <span class="cm-stat-value">{{ formatBytes(summary().totalMem) }}</span>
                  <span class="cm-stat-label">Memória</span>
               </div>
            </div>

            <!-- Charts grid: 4 distribution donuts -->
            <div class="cm-charts-row">
               <section class="cm-section cm-section--chart">
                  <h5 class="cm-section-title"><fa-icon [icon]="['fas', 'chart-pie']" />CPU</h5>
                  <div [chart]="cpuChart" class="cm-chart"></div>
               </section>
               <section class="cm-section cm-section--chart">
                  <h5 class="cm-section-title"><fa-icon [icon]="['fas', 'chart-pie']" />Memória</h5>
                  <div [chart]="memChart" class="cm-chart"></div>
               </section>
               <section class="cm-section cm-section--chart">
                  <h5 class="cm-section-title"><fa-icon [icon]="['fas', 'chart-pie']" />Hálózat</h5>
                  <div [chart]="netChart" class="cm-chart"></div>
               </section>
               <section class="cm-section cm-section--chart">
                  <h5 class="cm-section-title"><fa-icon [icon]="['fas', 'chart-pie']" />Lemez I/O</h5>
                  <div [chart]="blockChart" class="cm-chart"></div>
               </section>
            </div>

            <!-- Per-service replica cards -->
            @for (group of serviceGroups(); track group.serviceName) {
               <section class="cm-section">
                  <h5 class="cm-section-title">
                     <fa-icon [icon]="['fas', 'server']" />
                     {{ group.serviceName }}
                     <span class="cm-section-badge">{{ group.replicas.length }} replika</span>
                  </h5>
                  <div class="cm-cards">
                     @for (c of group.replicas; track c.key) {
                        <div
                           class="cm-card"
                           [class.cm-card--warn]="cardSeverity(c) === 'warn'"
                           [class.cm-card--crit]="cardSeverity(c) === 'crit'"
                        >
                           <div class="cm-card-top">
                              <span class="cm-replica">#{{ c.m.replicaIndex }}</span>
                              <span class="cm-container-id" [title]="c.m.containerName">{{ c.m.containerId }}</span>
                              <span class="cm-age" [class.cm-age--stale]="isStale(c.m.collectedAt)">
                                 {{ ageLabel(c.m.collectedAt) }}
                              </span>
                           </div>

                           <div class="cm-metric">
                              <div class="cm-metric-head">
                                 <span class="cm-metric-label">CPU</span>
                                 <span class="cm-metric-value" [style.--cm-bar]="severityColor(cpuSeverity(c.m.cpuUsagePercent))">
                                    {{ c.m.cpuUsagePercent.toFixed(1) }}%
                                 </span>
                              </div>
                              <div class="cm-progress" [style.--cm-bar]="severityColor(cpuSeverity(c.m.cpuUsagePercent))">
                                 <div class="cm-progress-fill" [style.width.%]="barWidth(c.m.cpuUsagePercent)"></div>
                              </div>
                           </div>

                           <div class="cm-metric">
                              <div class="cm-metric-head">
                                 <span class="cm-metric-label">Memória</span>
                                 <span class="cm-metric-value" [style.--cm-bar]="severityColor(memSeverity(c.m.memoryUsagePercent))">
                                    {{ formatBytes(c.m.memoryUsageBytes) }}
                                    @if (c.m.memoryLimitBytes > 0) {
                                       <span class="cm-metric-sub">/ {{ formatBytes(c.m.memoryLimitBytes) }}</span>
                                    }
                                 </span>
                              </div>
                              @if (c.m.memoryLimitBytes > 0) {
                                 <div class="cm-progress" [style.--cm-bar]="severityColor(memSeverity(c.m.memoryUsagePercent))">
                                    <div class="cm-progress-fill" [style.width.%]="c.m.memoryUsagePercent"></div>
                                 </div>
                              }
                           </div>

                           <div class="cm-io-grid">
                              <div class="cm-io-cell">
                                 <span class="cm-io-label"><fa-icon [icon]="['fas', 'arrow-down']" />Háló ↓</span>
                                 <span class="cm-io-value">{{ c.rates ? formatBps(c.rates.netRxBytesPerSec) : '—' }}</span>
                              </div>
                              <div class="cm-io-cell">
                                 <span class="cm-io-label"><fa-icon [icon]="['fas', 'arrow-up']" />Háló ↑</span>
                                 <span class="cm-io-value">{{ c.rates ? formatBps(c.rates.netTxBytesPerSec) : '—' }}</span>
                              </div>
                              <div class="cm-io-cell">
                                 <span class="cm-io-label"><fa-icon [icon]="['fas', 'hard-drive']" />Lemez R</span>
                                 <span class="cm-io-value">{{ c.rates ? formatBps(c.rates.blockReadBytesPerSec) : '—' }}</span>
                              </div>
                              <div class="cm-io-cell">
                                 <span class="cm-io-label"><fa-icon [icon]="['fas', 'hard-drive']" />Lemez Í</span>
                                 <span class="cm-io-value">{{ c.rates ? formatBps(c.rates.blockWriteBytesPerSec) : '—' }}</span>
                              </div>
                           </div>
                        </div>
                     }
                  </div>
               </section>
            }
         } @else if (liveDataService.connected()) {
            <div class="cm-empty">
               <fa-icon class="cm-empty-icon" [icon]="['fas', 'server']" />
               <p class="cm-empty-text">Várakozás az első adatra…</p>
            </div>
         } @else {
            <div class="cm-empty">
               <fa-icon class="cm-empty-icon" [icon]="['fas', 'circle-exclamation']" />
               <p class="cm-empty-text">Nincs élő kapcsolat</p>
            </div>
         }
      </div>
   `,
   styleUrls: ['./container-metrics-page.component.scss'],
   imports: [FaIconComponent, ChartModule],
})
export class ContainerMetricsPageComponent implements OnInit, OnDestroy {
   public readonly liveDataService = inject(LiveDataService);
   private readonly themeService = inject(ThemeService);
   private readonly destroyRef = inject(DestroyRef);
   private readonly prevSamples = new Map<string, PrevSample>();

   private readonly _enriched = signal<ReadonlyMap<string, EnrichedContainer>>(new Map());
   private readonly _themeTick = signal(0);
   private readonly _now = signal(Date.now());
   private clockInterval: ReturnType<typeof setInterval> | null = null;
   public readonly cpuChart: Chart;
   public readonly memChart: Chart;
   public readonly netChart: Chart;
   public readonly blockChart: Chart;

   public readonly serviceGroups = computed<ServiceGroup[]>(() => {
      const enriched = this._enriched();
      const groups = new Map<string, ServiceGroup>();
      for (const c of enriched.values()) {
         let group = groups.get(c.m.serviceName);
         if (!group) {
            group = { serviceName: c.m.serviceName, replicas: [] };
            groups.set(c.m.serviceName, group);
         }
         group.replicas.push(c);
      }
      for (const group of groups.values()) {
         group.replicas.sort((a, b) => a.m.replicaIndex - b.m.replicaIndex);
      }
      return [...groups.values()].sort((a, b) => a.serviceName.localeCompare(b.serviceName));
   });

   public readonly totalContainers = computed(() => this._enriched().size);

   public readonly summary = computed(() => {
      const all = [...this._enriched().values()];
      const totalCpu = all.reduce((sum, c) => sum + c.m.cpuUsagePercent, 0);
      return {
         containers: all.length,
         services: new Set(all.map((c) => c.m.serviceName)).size,
         avgCpu: all.length ? totalCpu / all.length : 0,
         totalMem: all.reduce((sum, c) => sum + c.m.memoryUsageBytes, 0),
      };
   });


   constructor() {
      this.cpuChart = this.makePieChart((y) => `${y.toFixed(1)}%`);
      this.memChart = this.makePieChart((y) => bytesLabel(y));
      this.netChart = this.makePieChart((y) => bpsLabel(y));
      this.blockChart = this.makePieChart((y) => bpsLabel(y));

      effect(() => {
         const current = this.liveDataService.containerMetrics();
         const enriched = new Map<string, EnrichedContainer>();
         for (const [key, m] of current) {
            const prev = this.prevSamples.get(key);
            const ts = new Date(m.collectedAt).getTime();
            let rates: ContainerRate | null = null;
            if (prev && ts > prev.ts) {
               const dtSec = (ts - prev.ts) / 1000;
               rates = {
                  netRxBytesPerSec: Math.max(0, (m.networkRxBytes - prev.rx) / dtSec),
                  netTxBytesPerSec: Math.max(0, (m.networkTxBytes - prev.tx) / dtSec),
                  blockReadBytesPerSec: Math.max(0, (m.blockReadBytes - prev.br) / dtSec),
                  blockWriteBytesPerSec: Math.max(0, (m.blockWriteBytes - prev.bw) / dtSec),
               };
            }
            this.prevSamples.set(key, {
               rx: m.networkRxBytes,
               tx: m.networkTxBytes,
               br: m.blockReadBytes,
               bw: m.blockWriteBytes,
               ts,
            });
            enriched.set(key, { key, m, rates });
         }
         this._enriched.set(enriched);
      });

      effect(() => {
         const enriched = this._enriched();
         this._themeTick();
         const bgColor = this.themeService.colors.backgroundColor;
         this.applyPieData(this.cpuChart, this.aggregateMetric(enriched, (c) => c.m.cpuUsagePercent), bgColor);
         this.applyPieData(this.memChart, this.aggregateMetric(enriched, (c) => c.m.memoryUsageBytes), bgColor);
         this.applyPieData(this.netChart, this.aggregateMetric(enriched, (c) => (c.rates ? c.rates.netRxBytesPerSec + c.rates.netTxBytesPerSec : 0)), bgColor);
         this.applyPieData(this.blockChart, this.aggregateMetric(enriched, (c) => (c.rates ? c.rates.blockReadBytesPerSec + c.rates.blockWriteBytesPerSec : 0)), bgColor);
      });

      this.themeService.themeChanged
         .pipe(takeUntilDestroyed())
         .subscribe(() => this._themeTick.update((t) => t + 1));
   }

   public async ngOnInit() {
      this.clockInterval = setInterval(() => this._now.set(Date.now()), 5000);
      await this.liveDataService.startContainerMetrics();
   }

   public ngOnDestroy() {
      if (this.clockInterval !== null) clearInterval(this.clockInterval);
      this.liveDataService.stopContainerMetrics();
   }

   // ── View helpers ───────────────────────────────────────────────────────────

   public barWidth(pct: number): number {
      return Math.min(100, Math.max(0, pct));
   }

   public ageLabel(isoDate: string): string {
      const s = Math.floor((this._now() - new Date(isoDate).getTime()) / 1000);
      if (s <= 0) return 'most';
      if (s < 60) return `${s} mp`;
      if (s < 3600) return `${Math.floor(s / 60)} p`;
      return `${Math.floor(s / 3600)} ó`;
   }

   public isStale(isoDate: string): boolean {
      return this._now() - new Date(isoDate).getTime() > 120_000;
   }

   public cpuSeverity(pct: number): Severity {
      if (pct >= 80) return 'crit';
      if (pct >= 50) return 'warn';
      return 'ok';
   }

   public memSeverity(pct: number): Severity {
      if (pct >= 80) return 'crit';
      if (pct >= 60) return 'warn';
      return 'ok';
   }

   public cardSeverity(c: EnrichedContainer): Severity {
      if (c.m.cpuUsagePercent >= 80 || c.m.memoryUsagePercent >= 80) return 'crit';
      if (c.m.cpuUsagePercent >= 50 || c.m.memoryUsagePercent >= 60) return 'warn';
      return 'ok';
   }

   public severityColor(s: Severity): string {
      if (s === 'crit') return 'var(--bs-danger)';
      if (s === 'warn') return '#f59e0b';
      return 'var(--bs-success)';
   }

   public formatBytes(bytes: number): string {
      return bytesLabel(bytes);
   }

   public formatBps(bps: number): string {
      return bpsLabel(bps);
   }

   // ── Chart helpers ──────────────────────────────────────────────────────────

   private aggregateMetric(
      enriched: ReadonlyMap<string, EnrichedContainer>,
      getValue: (c: EnrichedContainer) => number,
   ): Highcharts.PointOptionsObject[] {
      const now = Date.now();
      const serviceMap = new Map<string, number>();
      for (const c of enriched.values()) {
         if (now - new Date(c.m.collectedAt).getTime() > 120_000) continue;
         serviceMap.set(c.m.serviceName, (serviceMap.get(c.m.serviceName) ?? 0) + getValue(c));
      }
      const sortedNames = [...serviceMap.keys()].sort();
      return sortedNames.map((name) => ({
         name,
         y: Math.round((serviceMap.get(name) ?? 0) * 100) / 100,
         color: serviceColor(name),
      }));
   }

   private applyPieData(chart: Chart, data: Highcharts.PointOptionsObject[], bgColor: string): void {
      const ref = chart.ref;
      if (!ref) return;
      ref.update({ tooltip: { backgroundColor: bgColor } }, false, false);
      ref.series[0].setData(data, true, false);
   }

   private makePieChart(formatValue: (y: number) => string): Chart {
      return new Chart({
         chart: {
            type: 'pie',
            height: 190,
            backgroundColor: 'transparent',
            animation: false,
            style: { fontFamily: 'manrope, sans-serif' },
            spacing: [4, 4, 4, 4],
         },
         title: { text: '' },
         lang: { noData: 'Nincs adat', thousandsSep: ' ', decimalPoint: ',' },
         tooltip: {
            useHTML: true,
            padding: 0,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: 'rgba(128,128,128,0.25)',
            backgroundColor: 'transparent',
            shadow: { color: 'rgba(0,0,0,0.3)', offsetY: 6, width: 24, opacity: 0.15 },
            formatter(this: Highcharts.Point) {
               const textColor =
                  getComputedStyle(document.documentElement).getPropertyValue('--bs-primary').trim() || '#ff9d00';
               const pct = this.percentage?.toFixed(1) ?? '0';
               const val = formatValue(this.y ?? 0);
               return `<div style="box-sizing:border-box;padding:8px 12px;font:600 0.78rem manrope,sans-serif;color:${textColor}">
                  <div style="display:flex;align-items:center;gap:8px">
                     <span style="flex:none;width:8px;height:8px;border-radius:3px;background:${String(this.color)}"></span>
                     <span>${String(this.name)}</span>
                  </div>
                  <div style="margin-top:5px;font-variant-numeric:tabular-nums">
                     <span style="font-weight:800">${val}</span>
                     <span style="opacity:0.6;margin-left:6px">${pct}%</span>
                  </div>
               </div>`;
            },
         },
         legend: { enabled: false },
         plotOptions: {
            pie: {
               innerSize: '58%',
               borderWidth: 0,
               slicedOffset: 6,
               dataLabels: { enabled: false },
               showInLegend: false,
               states: { hover: { halo: { size: 6 } } },
            },
         },
         series: [{ type: 'pie', name: '', data: [] }],
         credits: { enabled: false },
      } as AngularChartOptions);
   }
}
