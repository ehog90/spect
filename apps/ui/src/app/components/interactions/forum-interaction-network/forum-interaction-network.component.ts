// Registers the `networkgraph` series type onto the same `highcharts.src`
// instance angular-highcharts uses (see sankey chart for the rationale).
import 'highcharts/esm/modules/networkgraph.src.js';

import {
   ChangeDetectionStrategy,
   ChangeDetectorRef,
   Component,
   OnChanges,
   SimpleChanges,
   inject,
   input,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';

import { IVoteRelationGraph } from '../interaction-relations';

@UntilDestroy()
@Component({
   selector: 'regor-forum-interaction-network',
   template: `
      <div class="vfn-wrapper" [attr.aria-busy]="loading()">
         @if (hasData) {
            <div [chart]="chart" class="chart-container" [class.is-loading]="loading()"></div>
            <div class="vfn-legend">
               <span><i class="vfn-dot vfn-up"></i> Upvote-kapcsolat</span>
               <span><i class="vfn-dot vfn-down"></i> Downvote-kapcsolat</span>
               <span><b class="vfn-leg-voter">Név</b> = inkább szavaz</span>
               <span><b class="vfn-leg-author">Név</b> = inkább kap</span>
               <span>Vastagság = mennyiség · részletek: mutass rá</span>
            </div>
         } @else if (!loading()) {
            <div class="vfn-empty">
               <fa-icon [icon]="['fas', 'inbox']" />
               <span>Nincs megjeleníthető szavazati kapcsolat ebben az időszakban.</span>
            </div>
         }
         @if (loading()) {
            <div class="vfn-loading" role="status" aria-live="polite">
               <span class="vfn-spinner" aria-hidden="true"></span>
               Hálózat töltése...
            </div>
         }
      </div>
   `,
   styleUrl: './forum-interaction-network.component.scss',
   imports: [ChartModule, FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForumInteractionNetworkComponent implements OnChanges {
   private readonly themeService = inject(ThemeService);
   private readonly changeDetectorRef = inject(ChangeDetectorRef);

   public readonly graph = input<IVoteRelationGraph>({ edges: [], nodeIds: [], weightById: {} });
   public readonly nameLookup = input<Record<string, { name: string; userName: string }>>({});
   public readonly loading = input(false);

   public chart: Chart;
   public hasData = false;

   // Node tints by role (reads on both themes).
   private readonly tintVoter = '#5aa9e6';
   private readonly tintAuthor = '#f0a35e';

   constructor() {
      this.themeService.themeChanged.pipe(untilDestroyed(this)).subscribe(() => this.buildChart());
   }

   public ngOnChanges(changes: SimpleChanges): void {
      if (changes.graph || changes.nameLookup) {
         this.buildChart();
      }
   }

   private buildChart(): void {
      const graph = this.graph();
      this.hasData = graph.edges.length > 0;
      if (!this.hasData) {
         this.changeDetectorRef.markForCheck();
         return;
      }

      const success = this.cssVar('--bs-success', '#198754');
      const danger = this.cssVar('--bs-danger', '#dc3545');
      const labelColor = this.themeService.colors.chartMain;
      const background = this.cssVar('--chart-background', '#3c4248');
      const voterColor = this.tintVoter;
      const authorColor = this.tintAuthor;

      // Per-node incoming/outgoing weight to tint by role (voter vs author).
      const inWeight: Record<string, number> = {};
      const outWeight: Record<string, number> = {};
      for (const edge of graph.edges) {
         outWeight[edge.from] = (outWeight[edge.from] ?? 0) + edge.total;
         inWeight[edge.to] = (inWeight[edge.to] ?? 0) + edge.total;
      }

      const maxWeight = Math.max(1, ...graph.nodeIds.map((id) => graph.weightById[id] ?? 0));
      const maxEdge = Math.max(1, ...graph.edges.map((edge) => edge.total));

      const nodes = graph.nodeIds.map((id) => {
         const entry = this.nameLookup()[id];
         const weight = graph.weightById[id] ?? 0;
         const ratio = Math.sqrt(weight / maxWeight);
         const role = (outWeight[id] ?? 0) >= (inWeight[id] ?? 0) ? this.tintVoter : this.tintAuthor;
         const avatar = entry?.userName ? `/avatars/${encodeURIComponent(entry.userName)}.jpg` : undefined;
         // Image markers size by width/height (radius is ignored for `url()`),
         // so set an explicit small diameter; they're rounded via the stylesheet.
         const diameter = 20 + 18 * ratio;
         return {
            id,
            name: entry?.name || id,
            color: role,
            marker: avatar
               ? { symbol: `url(${avatar})`, width: diameter, height: diameter, radius: diameter / 2 }
               : { symbol: 'circle', radius: 6 + 9 * ratio },
            // For the tooltip: how much this user gave vs received.
            custom: { out: outWeight[id] ?? 0, in: inWeight[id] ?? 0 },
            // Role shown by the label colour (blue = votes more, orange = receives more).
            dataLabels: {
               style: {
                  color: role,
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  textOutline: `2px ${background}`,
               },
            },
         };
      });

      const links = graph.edges.map((edge) => ({
         from: edge.from,
         to: edge.to,
         // Colour by dominant sentiment, thickness by total votes.
         color: edge.up >= edge.down ? success : danger,
         width: 1 + 7 * Math.sqrt(edge.total / maxEdge),
         custom: { total: edge.total, up: edge.up, down: edge.down },
      }));

      this.chart = new Chart({
         chart: {
            type: 'networkgraph',
            backgroundColor: 'transparent',
            // Big but viewport-relative so it stays usable on phones.
            height: Math.min(
               1000,
               Math.max(520, Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * 0.82)),
            ),
            spacing: [12, 12, 12, 12],
         },
         title: { text: '' },
         credits: { enabled: false },
         tooltip: {
            borderRadius: 6,
            shadow: false,
            useHTML: true,
            formatter: function (this: any) {
               if (this.point?.isNode) {
                  const c = this.point?.options?.custom ?? {};
                  return (
                     `<b>${this.point.name}</b><br/>` +
                     `<span style="color:${voterColor}">szavaz ${c.out ?? 0}</span> · ` +
                     `<span style="color:${authorColor}">kap ${c.in ?? 0}</span>`
                  );
               }
               const custom = this.point?.options?.custom ?? {};
               return (
                  `${this.point?.fromNode?.name} → ${this.point?.toNode?.name}<br/>` +
                  `<span style="color:${success}">▲ ${custom.up ?? 0}</span> ` +
                  `<span style="color:${danger}">▼ ${custom.down ?? 0}</span>`
               );
            },
         },
         plotOptions: {
            networkgraph: {
               keys: ['from', 'to'],
               draggable: true,
               layoutAlgorithm: {
                  enableSimulation: true,
                  integration: 'verlet',
                  initialPositions: 'circle',
                  linkLength: 120,
                  friction: -0.98,
                  gravitationalConstant: 0.08,
               },
               link: { width: 1.4, opacity: 0.5 },
            },
         },
         series: [
            {
               type: 'networkgraph',
               nodes,
               data: links,
               dataLabels: {
                  enabled: true,
                  // Node names only; relation weight reads from edge thickness
                  // and the hover tooltip.
                  linkFormat: '',
                  allowOverlap: false,
                  format: '{point.name}',
                  style: {
                     color: labelColor,
                     fontSize: '0.7rem',
                     fontWeight: '600',
                     textOutline: `2px ${background}`,
                  },
               },
            },
         ],
      } as any);

      this.changeDetectorRef.markForCheck();
   }

   private cssVar(name: string, fallback: string): string {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
   }
}
