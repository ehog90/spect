import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   OnInit,
   computed,
   inject,
   signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ContainerChartEntity,
   ContainerKpi,
   ContainerServiceSort,
   ContainerSeverity,
   ContainerState,
   ContainerTotals,
   ReplicaView,
   ServiceUsage,
   ServiceView,
} from '@app/types/container-metrics.type';
import {
   OTHER_DASHES,
   OTHER_ENTITY_ID,
   addUsage,
   cpuSeverity,
   emptyUsage,
   formatAge,
   formatBytes,
   formatInterval,
   formatPercent,
   formatRate,
   historyToCycles,
   memorySeverity,
   otherShade,
   servicePreset,
   slotColor,
   sparklinePath,
   worstSeverity,
} from '@helpers/container-metrics.helper';
import { ContainerMetricsDataService } from '@services/data/container-metrics-data.service';
import { LiveDataService } from '@services/live-data.service';
import { ThemeService } from '@services/theme.service';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';
import { ContainerMetricsStore } from './container-metrics.store';
import { ContainerResourcePanelComponent } from './container-resource-panel.component';
import { ContainerServiceCardComponent } from './container-service-card.component';
import { ContainerSparklineComponent } from './container-sparkline.component';

/** A replica that missed this many collection cycles is shown as inactive and left out of the totals. */
const INACTIVE_AFTER_CYCLES = 2.5;
/** No sample for this many cycles means the monitor (or the stream) has stopped. */
const STALL_AFTER_CYCLES = 3;
const TREND_CYCLES = 40;
const REPLICA_TREND_SAMPLES = 30;
const UNCHARTED_ORDER = 100;

const SEVERITY_LABELS: Record<ContainerSeverity, string> = { ok: 'Rendben', warn: 'Magas', crit: 'Kritikus' };

@Component({
   selector: 'regor-container-metrics-page',
   templateUrl: './container-metrics-page.component.html',
   styleUrls: ['./container-metrics-page.component.scss'],
   imports: [
      FaIconComponent,
      UiSegmentedComponent,
      ContainerResourcePanelComponent,
      ContainerServiceCardComponent,
      ContainerSparklineComponent,
   ],
   providers: [ContainerMetricsStore],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContainerMetricsPageComponent implements OnInit {
   public readonly liveDataService = inject(LiveDataService);
   private readonly store = inject(ContainerMetricsStore);
   private readonly historyData = inject(ContainerMetricsDataService);
   private readonly themeService = inject(ThemeService);
   private readonly destroyRef = inject(DestroyRef);

   public readonly dark = signal(isDarkTheme());
   /** Wall clock for the "x seconds ago" labels; a 5 s resolution is plenty for a 30 s collection interval. */
   public readonly now = signal(Date.now());
   public readonly filterText = signal('');
   public readonly sort = signal<ContainerServiceSort>('default');

   public readonly sortOptions: UiSegmentedOption[] = [
      { id: 'default', label: 'Alap', icon: ['fas', 'layer-group'] },
      { id: 'cpu', label: 'CPU', icon: ['fas', 'microchip'] },
      { id: 'memory', label: 'Memória', icon: ['fas', 'memory'] },
   ];

   private readonly snapshot = this.store.snapshot;
   public readonly cycles = computed(() => this.snapshot().cycles);

   /** `collectedAt` of the newest collection cycle. */
   public readonly lastSampleAt = computed(() => this.snapshot().cycles.at(-1)?.t ?? null);
   public readonly intervalMs = computed(() => this.snapshot().intervalMs);
   public readonly intervalLabel = computed(() => formatInterval(this.snapshot().intervalMs));
   public readonly hasData = computed(() => this.snapshot().containers.length > 0);

   public readonly stalled = computed(() => {
      const last = this.lastSampleAt();
      return last !== null && this.now() - last > this.snapshot().intervalMs * STALL_AFTER_CYCLES;
   });

   public readonly lastSampleLabel = computed(() => {
      const last = this.lastSampleAt();
      return last === null ? null : formatAge(this.now() - last);
   });

   public readonly services = computed<ServiceView[]>(() => {
      const { containers, intervalMs } = this.snapshot();
      const dark = this.dark();
      const activeSince = (this.lastSampleAt() ?? 0) - intervalMs * INACTIVE_AFTER_CYCLES;

      const byService = new Map<string, ContainerState[]>();
      for (const c of containers) {
         const list = byService.get(c.message.serviceName);
         if (list) list.push(c);
         else byService.set(c.message.serviceName, [c]);
      }

      const views: (ServiceView & { order: number })[] = [];
      for (const [name, states] of byService) {
         const preset = servicePreset(name);
         const replicas: ReplicaView[] = [];
         const inactiveReplicas: ReplicaView[] = [];
         const usage = emptyUsage();
         const totals: ContainerTotals = { netRx: 0, netTx: 0, diskRead: 0, diskWrite: 0 };

         for (const state of states.sort((a, b) => a.message.replicaIndex - b.message.replicaIndex)) {
            const view = replicaView(state);
            if (state.ts < activeSince) {
               inactiveReplicas.push(view);
               continue;
            }
            replicas.push(view);
            addUsage(usage, replicaUsage(view));
            totals.netRx += view.totals.netRx;
            totals.netTx += view.totals.netTx;
            totals.diskRead += view.totals.diskRead;
            totals.diskWrite += view.totals.diskWrite;
         }

         const severity = worstSeverity(...replicas.map((r) => r.severity));
         views.push({
            name,
            label: preset.label,
            icon: preset.icon,
            brand: preset.brand ?? null,
            color: slotColor(preset.colorSlot, dark),
            charted: preset.colorSlot !== undefined,
            order: preset.colorSlot ?? UNCHARTED_ORDER,
            replicas,
            inactiveReplicas,
            usage,
            totals,
            severity,
            severityLabel: SEVERITY_LABELS[severity],
            searchText:
               `${name} ${preset.label} ${states.map((s) => s.message.containerId).join(' ')}`.toLowerCase(),
         });
      }

      return views.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'hu'));
   });

   public readonly visibleServices = computed(() => {
      const query = this.filterText().trim().toLowerCase();
      const sort = this.sort();
      const list = query ? this.services().filter((s) => s.searchText.includes(query)) : [...this.services()];
      if (sort === 'cpu') list.sort((a, b) => b.usage.cpu - a.usage.cpu);
      if (sort === 'memory') list.sort((a, b) => b.usage.memory - a.usage.memory);
      return list;
   });

   /** Usage of the reporting replicas per service, for the resource panel. */
   public readonly currentUsage = computed<ReadonlyMap<string, ServiceUsage>>(
      () => new Map(this.services().map((s) => [s.name, s.usage])),
   );

   /** The charted services in palette order, then everything else folded into one "Egyéb" series. */
   public readonly chartEntities = computed<ContainerChartEntity[]>(() => {
      const services = this.services();
      const dark = this.dark();
      const rest = services.filter((s) => !s.charted);
      // A single uncoloured service stands on its own; several are grouped as "Egyéb" and shown one by one.
      const grouped = rest.length > 1;
      const restIndex = new Map(rest.map((s, i) => [s.name, i] as const));

      return services.map((s) => {
         const index = restIndex.get(s.name);
         return {
            id: s.name,
            label: s.label,
            icon: s.icon,
            brand: s.brand,
            color:
               index === undefined
                  ? s.color
                  : grouped
                    ? otherShade(index, rest.length, dark)
                    : slotColor(undefined, dark),
            members: [s.name],
            group: index !== undefined && grouped ? OTHER_ENTITY_ID : null,
            dash: index !== undefined && grouped ? OTHER_DASHES[index % OTHER_DASHES.length] : 'Solid',
         };
      });
   });

   public readonly summary = computed(() => {
      const services = this.services();
      let running = 0;
      let inactive = 0;
      let warn = 0;
      let crit = 0;
      let limited = 0;
      let limitedUsage = 0;
      let limitTotal = 0;
      const total = emptyUsage();
      for (const s of services) {
         running += s.replicas.length;
         inactive += s.inactiveReplicas.length;
         addUsage(total, s.usage);
         for (const r of s.replicas) {
            if (r.severity === 'crit') crit++;
            else if (r.severity === 'warn') warn++;
            if (r.memoryLimit > 0) {
               limited++;
               limitedUsage += r.memory;
               limitTotal += r.memoryLimit;
            }
         }
      }
      const top = (pick: (u: ServiceUsage) => number) =>
         services.reduce<ServiceView | null>(
            (best, s) => (!best || pick(s.usage) > pick(best.usage) ? s : best),
            null,
         );
      return {
         services: services.filter((s) => s.replicas.length > 0).length,
         running,
         inactive,
         warn,
         crit,
         total,
         limited,
         limitShare: limitTotal > 0 ? (limitedUsage / limitTotal) * 100 : null,
         topCpu: top((u) => u.cpu),
         topMemory: top((u) => u.memory),
      };
   });

   public readonly kpis = computed<ContainerKpi[]>(() => {
      const s = this.summary();
      const cycles = this.snapshot().cycles.slice(-TREND_CYCLES);
      const series = (pick: (u: ServiceUsage) => number, needsRates = false) =>
         sparklinePath(
            cycles.map((cycle) => {
               const sum = emptyUsage();
               for (const u of cycle.services.values()) addUsage(sum, u);
               return needsRates && !sum.ratesKnown ? null : pick(sum);
            }),
         );
      const rates = s.total.ratesKnown;
      const alerts = s.warn + s.crit;

      return [
         {
            id: 'cpu',
            label: 'CPU összesen',
            icon: 'microchip',
            value: formatPercent(s.total.cpu),
            detail: s.topCpu ? `legtöbb: ${s.topCpu.label} · ${formatPercent(s.topCpu.usage.cpu)}` : '—',
            trend: series((u) => u.cpu),
            severity: 'ok',
         },
         {
            id: 'memory',
            label: 'Memória',
            icon: 'memory',
            value: formatBytes(s.total.memory),
            detail:
               s.limitShare !== null
                  ? `${formatPercent(s.limitShare)} a limitekből (${s.limited} konténer)`
                  : s.topMemory
                    ? `legtöbb: ${s.topMemory.label}`
                    : '—',
            trend: series((u) => u.memory),
            severity: 'ok',
         },
         {
            id: 'network',
            label: 'Hálózat',
            icon: 'network-wired',
            value: rates ? formatRate(s.total.netRx + s.total.netTx) : '…',
            detail: rates
               ? `↓ ${formatRate(s.total.netRx)} · ↑ ${formatRate(s.total.netTx)}`
               : 'a második mintától',
            trend: series((u) => u.netRx + u.netTx, true),
            severity: 'ok',
         },
         {
            id: 'disk',
            label: 'Lemez I/O',
            icon: 'hard-drive',
            value: rates ? formatRate(s.total.diskRead + s.total.diskWrite) : '…',
            detail: rates
               ? `R ${formatRate(s.total.diskRead)} · W ${formatRate(s.total.diskWrite)}`
               : 'a második mintától',
            trend: series((u) => u.diskRead + u.diskWrite, true),
            severity: 'ok',
         },
         {
            id: 'containers',
            label: 'Konténerek',
            icon: 'cubes',
            value: String(s.running),
            detail: `${s.services} szolgáltatás${s.inactive > 0 ? ` · ${s.inactive} inaktív` : ''}`,
            trend: series((u) => u.replicas),
            severity: 'ok',
         },
         {
            id: 'alerts',
            label: 'Állapot',
            icon: s.crit > 0 ? 'circle-exclamation' : alerts > 0 ? 'triangle-exclamation' : 'circle-check',
            value: alerts === 0 ? 'Rendben' : `${alerts} riasztás`,
            detail:
               alerts === 0
                  ? 'nincs túlterhelt konténer'
                  : [s.crit > 0 ? `${s.crit} kritikus` : '', s.warn > 0 ? `${s.warn} magas` : '']
                       .filter(Boolean)
                       .join(' · '),
            trend: null,
            severity: s.crit > 0 ? 'crit' : alerts > 0 ? 'warn' : 'ok',
         },
      ];
   });

   public readonly skeletons = [0, 1, 2, 3];

   constructor() {
      this.themeService.themeChanged.pipe(takeUntilDestroyed()).subscribe(() => this.dark.set(isDarkTheme()));
   }

   public ngOnInit(): void {
      // Subscribe before joining: the server replays the latest sample of every container on join.
      this.liveDataService.containerMetricsEvents
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((message) => this.store.ingest(message));
      void this.liveDataService.startContainerMetrics();

      // The server only replays the latest sample per container, so the last hour comes from the history. It is a
      // bonus: without it the charts simply start empty and fill up with the live samples.
      this.historyData
         .getHistory(1)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe({
            next: (history) => this.store.seed(historyToCycles(history), history.resolutionSeconds * 1000),
            error: () => undefined,
         });

      const clock = setInterval(() => {
         if (document.visibilityState === 'visible') this.now.set(Date.now());
      }, 5000);

      this.destroyRef.onDestroy(() => {
         clearInterval(clock);
         this.liveDataService.stopContainerMetrics();
         this.store.destroy();
      });
   }

   public setSort(id: string): void {
      this.sort.set(id as ContainerServiceSort);
   }

   public onFilterInput(event: Event): void {
      this.filterText.set((event.target as HTMLInputElement).value);
   }

   public clearFilter(): void {
      this.filterText.set('');
   }
}

function isDarkTheme(): boolean {
   return !document.documentElement.classList.contains('light');
}

function replicaView(state: ContainerState): ReplicaView {
   const m = state.message;
   const cpuHistory = state.history.slice(-REPLICA_TREND_SAMPLES).map((s) => s.cpu);
   const memSeverity = m.memoryLimitBytes > 0 ? memorySeverity(m.memoryUsagePercent) : 'ok';
   return {
      key: state.key,
      replicaIndex: m.replicaIndex,
      containerId: m.containerId,
      containerName: m.containerName,
      collectedAt: state.ts,
      cpu: m.cpuUsagePercent,
      peakCpu: Math.max(...cpuHistory),
      memory: m.memoryUsageBytes,
      memoryLimit: m.memoryLimitBytes,
      memoryPercent: m.memoryUsagePercent,
      rates: state.rates,
      totals: {
         netRx: m.networkRxBytes,
         netTx: m.networkTxBytes,
         diskRead: m.blockReadBytes,
         diskWrite: m.blockWriteBytes,
      },
      cpuTrend: sparklinePath(cpuHistory),
      severity: worstSeverity(cpuSeverity(m.cpuUsagePercent), memSeverity),
   };
}

function replicaUsage(r: ReplicaView): ServiceUsage {
   return {
      replicas: 1,
      cpu: r.cpu,
      memory: r.memory,
      netRx: r.rates?.netRx ?? 0,
      netTx: r.rates?.netTx ?? 0,
      diskRead: r.rates?.diskRead ?? 0,
      diskWrite: r.rates?.diskWrite ?? 0,
      ratesKnown: r.rates !== null,
   };
}
