// Registers the `sankey` series type onto `highcharts/esm/highcharts.src` — the
// exact Highcharts instance angular-highcharts uses — so the `[chart]` directive
// below can render `type: 'sankey'`. (The non-`.src` module targets a different
// instance and would silently fail.)
import 'highcharts/esm/modules/sankey.src.js';

import {
   ChangeDetectionStrategy,
   ChangeDetectorRef,
   Component,
   OnChanges,
   SimpleChanges,
   inject,
   input,
} from '@angular/core';
import { IUserVoteSummary } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';

/** How many counterparties to show per side before bucketing the rest into "Egyéb". */
const MAX_COUNTERPARTIES_PER_SIDE = 12;

interface ISankeyLink {
   from: string;
   to: string;
   weight: number;
   color: string;
}

interface ISankeyNode {
   id: string;
   name: string;
   color: string;
}

@UntilDestroy()
@Component({
   selector: 'regor-vote-summary-chart',
   template: `
      <div class="vsc-wrapper" [attr.aria-busy]="loading()">
         @if (hasData) {
            <div [chart]="chart" class="chart-container" [class.is-loading]="loading()"></div>
         } @else if (!loading()) {
            <div class="vsc-empty">
               <fa-icon [icon]="['fas', 'inbox']" />
               <span>Nincs megjeleníthető szavazat ebben az időszakban.</span>
            </div>
         }
         @if (loading()) {
            <div class="vsc-loading" role="status" aria-live="polite">
               <span class="vsc-spinner" aria-hidden="true"></span>
               Grafikon töltése...
            </div>
         }
      </div>
   `,
   styleUrl: './vote-summary-chart.component.scss',
   imports: [ChartModule, FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VoteSummaryChartComponent implements OnChanges {
   private readonly themeService = inject(ThemeService);
   private readonly changeDetectorRef = inject(ChangeDetectorRef);

   public readonly summary = input<IUserVoteSummary | null>(null);
   public readonly centerLabel = input('');
   public readonly nameLookup = input<Record<string, string>>({});

   public readonly loading = input(false);

   public chart: Chart;
   public hasData = false;

   constructor() {
      this.themeService.themeChanged.pipe(untilDestroyed(this)).subscribe(() => this.buildChart());
   }

   public ngOnChanges(changes: SimpleChanges): void {
      if (changes.summary || changes.centerLabel || changes.nameLookup) {
         this.buildChart();
      }
   }

   private buildChart(): void {
      const summary = this.summary();
      this.hasData =
         !!summary &&
         summary.receivedUpvotes + summary.receivedDownvotes + summary.givenUpvotes + summary.givenDownvotes >
            0;

      if (!this.hasData || !summary) {
         this.changeDetectorRef.markForCheck();
         return;
      }

      const success = this.cssVar('--bs-success', '#198754');
      const danger = this.cssVar('--bs-danger', '#dc3545');
      const primary = this.cssVar('--bs-primary', '#cc4b00');
      const background = this.cssVar('--chart-background', '#3c4248');
      const labelColor = this.themeService.colors.chartMain;
      // Counterparty nodes get a neutral fill that reads in both themes and does
      // not clash with the amber/orange labels or the green/red links.
      const neutralNode = 'rgba(128, 128, 128, 0.55)';

      const centerId = summary.userId;
      const centerName = this.centerLabel() || 'Felhasználó';

      const nodes: ISankeyNode[] = [{ id: centerId, name: centerName, color: primary }];
      const links: ISankeyLink[] = [];

      // Received: others voted on this user → <voter> → user
      this.addSide(
         nodes,
         links,
         'in',
         summary.receivedUpvotesByUser,
         summary.receivedDownvotesByUser,
         (nodeId) => ({ from: nodeId, to: centerId }),
         { success, danger, neutral: neutralNode },
      );
      // Given: this user voted on others → user → <author>
      this.addSide(
         nodes,
         links,
         'out',
         summary.givenUpvotesByUser,
         summary.givenDownvotesByUser,
         (nodeId) => ({ from: centerId, to: nodeId }),
         { success, danger, neutral: neutralNode },
      );

      this.chart = new Chart({
         chart: {
            type: 'sankey',
            backgroundColor: 'transparent',
            animation: false,
            height: 440,
            spacing: [16, 110, 16, 110],
         },
         title: { text: '' },
         credits: { enabled: false },
         tooltip: {
            borderRadius: 6,
            shadow: false,
            nodeFormat: '{point.name}: <b>{point.sum}</b>',
            pointFormat: '{point.fromNode.name} → {point.toNode.name}: <b>{point.weight}</b>',
         },
         plotOptions: {
            sankey: {
               nodeWidth: 22,
               nodePadding: 14,
               linkOpacity: 0.65,
               states: {
                  hover: { linkOpacity: 0.95 },
               },
            },
            series: { animation: false },
         },
         series: [
            {
               type: 'sankey',
               name: 'Szavazatok',
               nodes,
               data: links,
               dataLabels: {
                  enabled: true,
                  nodeFormat: '{point.name}: {point.sum}',
                  // A halo in the chart background colour keeps labels readable
                  // over nodes and coloured links in both light and dark themes.
                  style: {
                     color: labelColor,
                     fontSize: '0.78rem',
                     fontWeight: '700',
                     textOutline: `3px ${background}`,
                  },
               },
            },
         ],
      } as any);

      this.changeDetectorRef.markForCheck();
   }

   /**
    * Builds the nodes and up/down links for one side of the diagram (received or
    * given), ranking counterparties by total votes and bucketing the long tail
    * into a single "Egyéb" node so the chart stays readable.
    */
   private addSide(
      nodes: ISankeyNode[],
      links: ISankeyLink[],
      prefix: 'in' | 'out',
      upMap: Record<string, number>,
      downMap: Record<string, number>,
      endpoints: (nodeId: string) => { from: string; to: string },
      colors: { success: string; danger: string; neutral: string },
   ): void {
      const up = upMap ?? {};
      const down = downMap ?? {};
      const ids = Array.from(new Set([...Object.keys(up), ...Object.keys(down)]));
      if (ids.length === 0) {
         return;
      }

      const totalFor = (id: string) => (up[id] ?? 0) + (down[id] ?? 0);
      ids.sort((a, b) => totalFor(b) - totalFor(a));

      const kept = ids.slice(0, MAX_COUNTERPARTIES_PER_SIDE);
      const rest = ids.slice(MAX_COUNTERPARTIES_PER_SIDE);

      const addLinks = (nodeId: string, upWeight: number, downWeight: number) => {
         const ends = endpoints(nodeId);
         if (upWeight > 0) {
            links.push({ ...ends, weight: upWeight, color: colors.success });
         }
         if (downWeight > 0) {
            links.push({ ...ends, weight: downWeight, color: colors.danger });
         }
      };

      for (const id of kept) {
         const nodeId = `${prefix}:${id}`;
         nodes.push({ id: nodeId, name: this.nameLookup()[id] || id, color: colors.neutral });
         addLinks(nodeId, up[id] ?? 0, down[id] ?? 0);
      }

      if (rest.length > 0) {
         const restUp = rest.reduce((sum, id) => sum + (up[id] ?? 0), 0);
         const restDown = rest.reduce((sum, id) => sum + (down[id] ?? 0), 0);
         const nodeId = `${prefix}:__other__`;
         nodes.push({ id: nodeId, name: `Egyéb (${rest.length})`, color: colors.neutral });
         addLinks(nodeId, restUp, restDown);
      }
   }

   private cssVar(name: string, fallback: string): string {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
   }
}
