import {
   Component,
   DestroyRef,
   ElementRef,
   NgZone,
   afterNextRender,
   computed,
   effect,
   inject,
   input,
   output,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Subscription, catchError, of } from 'rxjs';
import {
   AdditiveBlending,
   BufferGeometry,
   CanvasTexture,
   Color,
   ConeGeometry,
   CylinderGeometry,
   Float32BufferAttribute,
   FrontSide,
   Group,
   Mesh,
   MeshBasicMaterial,
   PerspectiveCamera,
   Points,
   PointsMaterial,
   Raycaster,
   Scene,
   SphereGeometry,
   Sprite,
   SpriteMaterial,
   SRGBColorSpace,
   Vector2,
   Vector3,
   WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import {
   VoteRelationGraph,
   MIN_MAX_EDGES,
   MAX_MAX_EDGES,
   DEFAULT_MAX_EDGES,
   buildForumRelationGraph,
   buildNameLookup,
} from '../interaction-relations';
import { detectCommunities, separateCommunities, campsSignal } from '../cluster.client';
import { InteractionInsightsComponent } from '../interaction-insights/interaction-insights.component';
import { CAMP_COLORS } from '../interaction-analysis';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { computeLayout } from '../layout-core';
import { edgeCountFactor } from '../edge-style';
import { InteractionViewSettingsComponent } from '../interaction-view-settings/interaction-view-settings.component';
import { Store } from '@ngxs/store';
import { VoteState } from '@app/store/vote/vote.state';
import {
   COUNT_INFLUENCE_MAX,
   EDGE_THICKNESS_MAX,
   InteractionViewState,
} from '@app/store/interaction-view/interaction-view.state';
import { SetVoteGlowCategory } from '@app/store/vote/vote.actions';
import { ModalWindowService } from '@services/modal-window.service';
import { isIos } from '@helpers/platform.helper';
import { UserDataService } from '@services/data/user-data.service';
import { VoteService } from '@services/data/vote.service';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { NameLookup } from '@app/types/user.type';
import { InteractionData, RelationMaps } from '@app/types/vote.type';
import { LeidenResult } from '@app/types/chart.type';

type MeshNode = {
   id: string;
   name: string;
   userName?: string;
   inWeight: number;
   outWeight: number;
   replyOut: number;
   replyIn: number;
   /** Upvotes received — ranks the "most loved" opinion leaders. */
   upIn: number;
   /** Downvotes received — ranks the "most hated" opinion leaders. */
   downIn: number;
   total: number;
};

/** Communities (Leiden) or camps of one graph: index per node id, plus the color of each index. */
type Clustering = {
   graph: VoteRelationGraph;
   byId: Map<string, number>;
   result: LeidenResult;
   /** `CLUSTER_OTHER_COLOR` marks a group that gets no hull. */
   colors: string[];
};

let nextChartId = 1;

const EMPTY_GRAPH: VoteRelationGraph = { edges: [], nodeIds: [], weightById: {} };

/** Distinct community hues, largest community first; communities past the palette share a neutral grey. */
const CLUSTER_COLORS = [
   '#4e79a7',
   '#f28e2b',
   '#e15759',
   '#76b7b2',
   '#59a14f',
   '#edc948',
   '#b07aa1',
   '#ff9da7',
   '#9c755f',
   '#86bcb6',
   '#d37295',
   '#8cd17d',
];
const CLUSTER_OTHER_COLOR = '#8a8f98';
/** Communities smaller than this get no hull and share the neutral grey. */
const CLUSTER_MIN_SIZE = 3;

/** Which opinion-leader cohort is currently highlighted with a glow. */
type GlowCategory = 'loved' | 'hated' | 'engaged' | 'all';

type Pickable = {
   sprite: Sprite;
   node: MeshNode;
};

type Edge = {
   shaft: Mesh;
   arrow: Mesh;
   fromId: string;
   toId: string;
   /** Shaft endpoints (actor → recipient), used to animate flow dots. */
   from: Vector3;
   to: Vector3;
   color: string;
};

@Component({
   selector: 'regor-forum-interaction-mesh-3d',
   template: `
      <div class="g3-wrap" [class.g3-fakescreen]="fakeFullscreen()" [class.g3-minimal]="minimal()" #wrap>
         <canvas #canvas class="g3-canvas"></canvas>

         @if (!hasData() && !isLoading()) {
            <div class="g3-empty">
               <fa-icon [icon]="['fas', 'inbox']" />
               <span>{{ emptyText() }}</span>
            </div>
         }
         @if (isLoading()) {
            <div class="g3-loading" role="status" aria-live="polite">
               <span class="g3-spinner" aria-hidden="true"></span>
               3D háló töltése...
            </div>
         }

         @if (hovered(); as h) {
            <div class="g3-tooltip" [style.left.px]="hoverPos().x" [style.top.px]="hoverPos().y">
               <strong>{{ h.name }}</strong>
               <span class="g3-tt-row g3-up"><fa-icon icon="arrow-up" /> ad {{ h.outWeight }}</span>
               <span class="g3-tt-row g3-in"><fa-icon icon="arrow-down" /> kap {{ h.inWeight }}</span>
               @if (h.replyOut > 0) {
                  <span class="g3-tt-row g3-reply"><fa-icon icon="reply" /> válaszolt {{ h.replyOut }}</span>
               }
               @if (hoveredCluster(); as c) {
                  <span class="g3-tt-row g3-tt-cluster">
                     <i class="g3-swatch" [style.background]="c.color"></i> {{ c.label }}
                  </span>
               }
            </div>
         }

         @if (hasData() && !minimal()) {
            <div class="g3-legend">
               <span><i class="g3-dot g3-up"></i> Upvote</span>
               <span><i class="g3-dot g3-down"></i> Downvote</span>
               <span><i class="g3-dot g3-reply"></i> Válasz</span>
               @if (!activeClustering()) {
                  <span><i class="g3-ring g3-voter"></i> Inkább szavaz</span>
                  <span><i class="g3-ring g3-author"></i> Inkább kap</span>
               }
               <span
                  ><fa-icon icon="arrow-right-long" /> A nyíl: szavazó → szerző · vastagság = mennyiség</span
               >
               @if (clustersOn() && clusterSummary(); as cs) {
                  <span class="g3-legend-cluster" role="status">
                     <ng-container *ngTemplateOutlet="clusterText; context: { $implicit: cs }" />
                  </span>
               }
               @if (campSummary(); as camps) {
                  <span class="g3-legend-cluster" role="status">
                     <ng-container *ngTemplateOutlet="campText; context: { $implicit: camps }" />
                  </span>
               }
            </div>
         }

         <div class="g3-search-wrap">
            <div class="g3-search-row">
               <fa-icon icon="search" />
               <input
                  type="search"
                  class="g3-search-text"
                  placeholder="Keresés..."
                  autocomplete="off"
                  [disabled]="ctrlsDisabled()"
                  [value]="searchQuery()"
                  (input)="onSearchInput($event)"
               />
               @if (searchQuery()) {
                  <button type="button" class="g3-search-clear" (click)="clearSearch()">
                     <fa-icon icon="times" />
                  </button>
               }
            </div>
            @if (searchResults().length) {
               <div class="g3-search-dropdown">
                  @for (r of searchResults(); track r.id) {
                     <button type="button" class="g3-search-item" (click)="selectSearchResult(r.id)">
                        {{ r.name }}
                     </button>
                  }
               </div>
            }
         </div>

         <ng-template #clusterToggle>
            <button
               type="button"
               class="g3-ctrl-btn"
               [class.active]="clustersOn()"
               [disabled]="ctrlsDisabled()"
               (click)="toggleClusters()"
               [title]="clustersOn() ? 'Leiden-klaszterek elrejtése' : 'Leiden-klaszterek mutatása'"
               [attr.aria-pressed]="clustersOn()"
            >
               @if (clusterComputing() && clustersOn()) {
                  <span class="g3-spinner g3-spinner--sm" aria-hidden="true"></span>
               } @else {
                  <fa-icon [icon]="['fas', 'circle-nodes']" />
               }
            </button>
         </ng-template>

         <ng-template #campToggle>
            <button
               type="button"
               class="g3-ctrl-btn"
               [class.active]="campsOn()"
               [disabled]="ctrlsDisabled() || (!campsOn() && !camps()?.split)"
               (click)="toggleCamps()"
               [title]="
                  campsOn() ? 'Táborok elrejtése' : camps()?.split ? 'Táborok mutatása' : 'Nincs két tábor'
               "
               [attr.aria-pressed]="campsOn()"
            >
               @if (clusterComputing() && campsOn()) {
                  <span class="g3-spinner g3-spinner--sm" aria-hidden="true"></span>
               } @else {
                  <fa-icon [icon]="['fas', 'scale-balanced']" />
               }
            </button>
         </ng-template>

         <ng-template #campText let-camps>
            <fa-icon [icon]="['fas', 'scale-balanced']" />
            <i class="g3-swatch" [style.background]="campColors[0]"></i> A tábor ({{ camps.a }})
            <i class="g3-swatch" [style.background]="campColors[1]"></i> B tábor ({{ camps.b }})
         </ng-template>

         <ng-template #fullscreenToggle>
            <button
               type="button"
               class="g3-ctrl-btn"
               (click)="toggleFullscreen()"
               [title]="isFullscreen() ? 'Kilépés a teljes képernyőből' : 'Teljes képernyő'"
            >
               <fa-icon [icon]="['fas', isFullscreen() ? 'compress' : 'expand']" />
            </button>
         </ng-template>

         <ng-template #clusterText let-cs>
            <fa-icon [icon]="['fas', 'circle-nodes']" />
            <span
               ><b>{{ cs.count }}</b> klaszter · <b>{{ cs.major }}</b> nagyobb ·</span
            >
            <span
               class="g3-q"
               tabindex="0"
               role="button"
               [attr.aria-label]="'Modularitás: ' + cs.modularity + ', ' + cs.level.label + '. Magyarázat.'"
               [attr.aria-describedby]="qHelpId"
            >
               Q = {{ cs.modularity }}
               <span class="g3-q-meter" aria-hidden="true">
                  <span class="g3-q-marker" [style.left.%]="cs.percent"></span>
               </span>
               <span class="g3-q-level" [attr.data-level]="cs.level.key">{{ cs.level.label }}</span>
               <fa-icon class="g3-q-info" [icon]="['fas', 'circle-info']" />
               <div class="g3-q-pop" [id]="qHelpId" role="tooltip">
                  <div class="g3-q-pop-title">Modularitás (Q)</div>
                  <div>
                     Azt méri, mennyire válnak szét a felhasználók jól elkülönülő csoportokra: a klasztereken
                     belüli interakciók arányát veti össze azzal, amit véletlenszerű kapcsolódásnál várnánk.
                  </div>
                  <div class="g3-q-scale">
                     @for (level of modularityLevels; track level.key) {
                        <div class="g3-q-scale-row" [class.current]="level.key === cs.level.key">
                           <i class="g3-q-swatch" [attr.data-level]="level.key"></i>
                           <b>{{ level.range }}</b> {{ level.label }} — {{ level.hint }}
                        </div>
                     }
                  </div>
                  <div class="g3-q-pop-note">
                     A magas Q nem jó vagy rossz: azt jelzi, hogy a fórum inkább zárt buborékokban, vagy
                     inkább mindenki mindenkivel beszélget.
                  </div>
               </div>
            </span>
         </ng-template>

         @if (minimal() && clustersOn() && clusterSummary(); as cs) {
            <div class="g3-cluster-info" role="status">
               <ng-container *ngTemplateOutlet="clusterText; context: { $implicit: cs }" />
            </div>
         }
         @if (minimal() && campSummary(); as camps) {
            <div class="g3-cluster-info" role="status">
               <ng-container *ngTemplateOutlet="campText; context: { $implicit: camps }" />
            </div>
         }

         @if (minimal()) {
            <div class="g3-top-right">
               <div class="g3-controls">
                  @if (selfManaged()) {
                     <button
                        type="button"
                        class="g3-ctrl-btn g3-vt g3-vt-votes"
                        [class.active]="ownShowVotes()"
                        [disabled]="ctrlsDisabled()"
                        (click)="toggleOwnFilter('votes')"
                        [attr.aria-pressed]="ownShowVotes()"
                        title="Szavazatok mutatása"
                     >
                        <fa-icon [icon]="['fas', 'arrows-up-down']" />
                     </button>
                     <button
                        type="button"
                        class="g3-ctrl-btn g3-vt g3-vt-reply"
                        [class.active]="ownShowReplies()"
                        [disabled]="ctrlsDisabled()"
                        (click)="toggleOwnFilter('replies')"
                        [attr.aria-pressed]="ownShowReplies()"
                        title="Válaszok mutatása"
                     >
                        <fa-icon icon="reply" />
                     </button>
                     <span class="g3-ctrl-sep"></span>
                  }
                  <ng-container [ngTemplateOutlet]="clusterToggle" />
                  <ng-container [ngTemplateOutlet]="campToggle" />
                  @if (canFullscreenMinimal) {
                     <ng-container [ngTemplateOutlet]="fullscreenToggle" />
                  }
               </div>
            </div>
         } @else {
            <div class="g3-top-right">
               <div class="g3-controls">
                  <button
                     type="button"
                     class="g3-ctrl-btn g3-vt g3-vt-up"
                     [class.active]="showUp()"
                     [disabled]="ctrlsDisabled()"
                     (click)="voteFilterToggle.emit('up')"
                     title="Upvote-ok mutatása"
                  >
                     <fa-icon icon="arrow-up" />
                  </button>
                  <button
                     type="button"
                     class="g3-ctrl-btn g3-vt g3-vt-down"
                     [class.active]="showDown()"
                     [disabled]="ctrlsDisabled()"
                     (click)="voteFilterToggle.emit('down')"
                     title="Downvote-ok mutatása"
                  >
                     <fa-icon icon="arrow-down" />
                  </button>
                  <button
                     type="button"
                     class="g3-ctrl-btn g3-vt g3-vt-reply"
                     [class.active]="showReply()"
                     [disabled]="ctrlsDisabled()"
                     (click)="voteFilterToggle.emit('reply')"
                     title="Válaszok mutatása"
                  >
                     <fa-icon icon="reply" />
                  </button>
                  <span class="g3-ctrl-sep"></span>
                  <button
                     type="button"
                     class="g3-ctrl-btn"
                     [disabled]="ctrlsDisabled()"
                     (click)="zoomOut()"
                     title="Kicsinyítés"
                  >
                     <fa-icon [icon]="['fas', 'magnifying-glass-minus']" />
                  </button>
                  <button
                     type="button"
                     class="g3-ctrl-btn"
                     [disabled]="ctrlsDisabled()"
                     (click)="zoomIn()"
                     title="Nagyítás"
                  >
                     <fa-icon [icon]="['fas', 'magnifying-glass-plus']" />
                  </button>
                  <button
                     type="button"
                     class="g3-ctrl-btn"
                     (click)="openSettings()"
                     title="Megjelenítés beállításai"
                  >
                     <fa-icon [icon]="['fas', 'sliders']" />
                  </button>
                  <ng-container [ngTemplateOutlet]="clusterToggle" />
                  <ng-container [ngTemplateOutlet]="campToggle" />
                  <div class="g3-glow-wrap">
                     <button
                        type="button"
                        class="g3-ctrl-btn"
                        [class.active]="glowCategory()"
                        [disabled]="ctrlsDisabled()"
                        (click)="toggleGlowMenu()"
                        title="Véleményvezérek kiemelése"
                     >
                        <fa-icon [icon]="['fas', 'crown']" />
                     </button>
                     @if (glowMenuOpen()) {
                        <div class="g3-glow-menu">
                           <button
                              type="button"
                              [class.active]="glowCategory() === 'loved'"
                              (click)="setGlow('loved')"
                           >
                              <i class="g3-swatch g3-loved"></i> Legtöbb pozitív
                           </button>
                           <button
                              type="button"
                              [class.active]="glowCategory() === 'hated'"
                              (click)="setGlow('hated')"
                           >
                              <i class="g3-swatch g3-hated"></i> Legtöbb negatív
                           </button>
                           <button
                              type="button"
                              [class.active]="glowCategory() === 'engaged'"
                              (click)="setGlow('engaged')"
                           >
                              <i class="g3-swatch g3-engaged"></i> Legaktívabb
                           </button>
                           <button
                              type="button"
                              [class.active]="glowCategory() === 'all'"
                              (click)="setGlow('all')"
                           >
                              <i class="g3-swatch g3-all"></i> Mind
                           </button>
                           @if (glowCategory()) {
                              <button type="button" class="g3-glow-off" (click)="setGlow(null)">
                                 <fa-icon icon="times" /> Kikapcsolás
                              </button>
                           }
                        </div>
                     }
                  </div>
                  <ng-container [ngTemplateOutlet]="fullscreenToggle" />
               </div>
               <div class="g3-conn" [class.g3-conn--disabled]="ctrlsDisabled()">
                  <regor-range-selector
                     [value]="connectionLimit()"
                     (valueChange)="connectionLimitChange.emit($event)"
                     [min]="connMin"
                     [max]="connMax"
                     [step]="connStep"
                     [disabled]="ctrlsDisabled()"
                     ariaLabel="Kapcsolatok száma"
                     [textTemplateStable]="connStable"
                     [textTemplateDirty]="connDirty"
                  />
                  <ng-template let-value #connStable>
                     <span class="g3-conn-label">{{ value }} kapcsolat</span>
                  </ng-template>
                  <ng-template let-value #connDirty>
                     <span class="g3-conn-label g3-conn-dirty">{{ value }} kapcsolat</span>
                  </ng-template>
               </div>
               <div class="g3-conn">
                  <regor-range-selector
                     [value]="daysBack()"
                     (valueChange)="daysBackChange.emit($event)"
                     (rangeChanged)="daysBackConfirmed.emit()"
                     [min]="1"
                     [max]="30"
                     [step]="1"
                     ariaLabel="Napok száma"
                     [textTemplateStable]="daysStable"
                     [textTemplateDirty]="daysDirty"
                  />
                  <ng-template let-value #daysStable>
                     <span class="g3-conn-label"
                        >Elmúlt <b>{{ value }}</b> nap</span
                     >
                  </ng-template>
                  <ng-template let-value #daysDirty>
                     <span class="g3-conn-label g3-conn-dirty"
                        >Elmúlt <b>{{ value }}</b> nap</span
                     >
                  </ng-template>
               </div>
               <span class="g3-hint">Húzás: forgat · Csíp: zoom</span>
            </div>
         }
      </div>

      @if (hasData()) {
         @if (insights(); as data) {
            @if (camps(); as c) {
               <regor-interaction-insights
                  [data]="data"
                  [camps]="c"
                  [open]="insightsOpen()"
                  [timeNote]="timeNote()"
               />
            }
         }
      }
   `,
   styleUrl: './forum-interaction-mesh-3d.component.scss',
   imports: [FaIconComponent, InteractionInsightsComponent, NgTemplateOutlet, RangeSelectorComponent],
})
export class ForumInteractionMesh3dComponent {
   private readonly zone = inject(NgZone);
   private readonly destroyRef = inject(DestroyRef);
   private readonly store = inject(Store);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly voteService = inject(VoteService);
   private readonly userDataService = inject(UserDataService);
   public readonly graph = input<VoteRelationGraph>(EMPTY_GRAPH);
   public readonly nameLookup = input<NameLookup>({});
   public readonly loading = input(false);
   /**
    * When set, the chart loads the relations of this forum for `daysBack` itself (and resolves the user names),
    * ignoring `graph`, `nameLookup` and `loading`. Used where no page owns the data, such as the chat cards.
    */
   public readonly forumId = input<string | null>(null);
   /**
    * Relations the page already has, such as a thread's. Like with `forumId`, the chart filters them itself (votes /
    * replies toggles) and resolves the user names, ignoring `graph`, `nameLookup` and `loading`.
    */
   public readonly relations = input<RelationMaps | null>(null);
   /**
    * What the insights panel analyses when the chart's own data is not enough: the page's relations with their
    * activity. With `forumId` alone the loaded relations are analysed.
    */
   public readonly analysis = input<InteractionData | null>(null);
   public readonly insightsOpen = input(true);
   /** What the times of the analysed activity mean. */
   public readonly timeNote = input('a kommentek írásának ideje szerint');
   public readonly emptyText = input('Nincs megjeleníthető szavazati kapcsolat ebben az időszakban.');
   protected readonly selfManaged = computed(() => this.forumId() !== null || this.relations() !== null);

   private readonly ownRelations = signal<InteractionData | null>(null);
   protected readonly insights = computed(() => this.analysis() ?? this.ownRelations());
   protected readonly camps = campsSignal(this.insights);
   /** Self-managed mode's own filters: all votes (up and down) and replies, toggled on the chart. */
   protected readonly ownShowVotes = signal(true);
   protected readonly ownShowReplies = signal(true);
   private readonly ownGraph = computed(() => {
      const relations = this.ownRelations();
      if (!relations) return EMPTY_GRAPH;
      const votes = this.ownShowVotes();
      return buildForumRelationGraph(
         relations,
         { up: votes, down: votes, reply: this.ownShowReplies() },
         this.connectionLimit(),
      );
   });
   private readonly ownNames = signal<NameLookup>({});
   private readonly ownMonitor = createMonitorSignal();
   private ownSubscription?: Subscription;
   private readonly activeGraph = computed(() => (this.selfManaged() ? this.ownGraph() : this.graph()));
   private readonly activeNames = computed(() => (this.selfManaged() ? this.ownNames() : this.nameLookup()));
   protected readonly isLoading = computed(() =>
      this.selfManaged() ? this.ownMonitor().isActive : this.loading(),
   );
   /** Compact embedding: only the search box stays; toolbar, range sliders, legend and hint are hidden. */
   public readonly minimal = input(false);

   /** Max relations/profiles to draw; two-way bound + persisted by the parent. */
   public readonly connectionLimit = input<number>(DEFAULT_MAX_EDGES);
   public readonly connectionLimitChange = output<number>();

   /** Days-back window; two-way bound + reloaded on commit by the parent. */
   public readonly daysBack = input<number>(30);
   public readonly daysBackChange = output<number>();
   public readonly daysBackConfirmed = output<void>();

   /** Vote-type filter state, owned by the parent; the toolbar toggles emit. */
   public readonly showUp = input(true);
   public readonly showDown = input(true);
   public readonly showReply = input(true);
   public readonly voteFilterToggle = output<'up' | 'down' | 'reply'>();

   protected readonly connMin = MIN_MAX_EDGES;
   protected readonly connMax = MAX_MAX_EDGES;
   protected readonly connStep = 100;

   protected readonly hasData = signal(false);
   protected readonly ctrlsDisabled = computed(() => !this.hasData() || this.isLoading());
   protected readonly hovered = signal<MeshNode | null>(null);
   protected readonly hoverPos = signal<{ x: number; y: number }>({ x: 0, y: 0 });
   protected readonly isFullscreen = signal(false);
   /** The chat card offers fullscreen everywhere but iOS, where it only falls back to a fixed overlay. */
   protected readonly canFullscreenMinimal = !isIos();
   protected readonly fakeFullscreen = signal(false);
   protected readonly autoRotate = this.store.selectSignal(InteractionViewState.mesh('autoRotate'));
   private readonly clusterCliques = this.store.selectSignal(InteractionViewState.mesh('clusterCliques'));
   private readonly bridgeLovedHated = this.store.selectSignal(InteractionViewState.mesh('bridgeLovedHated'));
   private readonly badgeDistance = this.store.selectSignal(InteractionViewState.mesh('badgeDistance'));
   private readonly storedEdgeThickness = this.store.selectSignal(InteractionViewState.mesh('edgeThickness'));
   private readonly storedCountInfluence = this.store.selectSignal(
      InteractionViewState.mesh('countInfluence'),
   );
   /** The minimal (embedded) mode ignores the saved view settings: thickest lines, strongest count scaling. */
   private readonly edgeThickness = computed(() =>
      this.minimal() ? EDGE_THICKNESS_MAX : this.storedEdgeThickness(),
   );
   private readonly countInfluence = computed(() =>
      this.minimal() ? COUNT_INFLUENCE_MAX : this.storedCountInfluence(),
   );
   protected readonly glowCategory = signal<GlowCategory | null>(
      this.store.selectSnapshot(VoteState.getGlowCategory),
   );
   protected readonly glowMenuOpen = signal(false);
   protected readonly searchQuery = signal('');
   private selectedNodeId: string | null = null;
   protected readonly nodeList = signal<Array<{ id: string; name: string }>>([]);
   protected readonly searchResults = computed(() => {
      const q = this.searchQuery().toLowerCase().trim();
      if (q.length < 1) return [];
      return this.nodeList()
         .filter((n) => n.name.toLowerCase().includes(q) || n.id.toLowerCase().includes(q))
         .slice(0, 8);
   });

   private readonly wrap = viewChild.required<ElementRef<HTMLDivElement>>('wrap');
   private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

   private renderer?: WebGLRenderer;
   private scene?: Scene;
   private camera?: PerspectiveCamera;
   private controls?: OrbitControls;
   private graphGroup?: Group;
   private pickables: Pickable[] = [];
   private edges: Edge[] = [];
   private nodePositions = new Map<string, Vector3>();
   /** Last computed layout, reused when only line styling changes. */
   private cachedLayout: Map<string, Vector3> | null = null;
   private flyFrame = 0;
   private pointerDownPos = { x: 0, y: 0 };
   private isDragging = false;
   private readonly raycaster = new Raycaster();
   private readonly pointer = new Vector2();
   private frame = 0;
   private readonly ready = signal(false);

   // Selection decorations: circles around the focused user + their partners,
   // and dots that stream along the connecting lines.
   private selectionGroup?: Group;
   private highlightRings: Sprite[] = [];
   private flowDots: Array<{ sprite: Sprite; from: Vector3; to: Vector3; phase: number }> = [];
   private selectAnimFrame = 0;
   private selectClock = 0;
   private ringTexture?: CanvasTexture;
   private dotTexture?: CanvasTexture;

   // Opinion-leader glow: soft colored halos behind the top users of a cohort.
   private meshNodes: MeshNode[] = [];
   private leaderGroup?: Group;
   private leaderGlows: Sprite[] = [];
   private glowTexture?: CanvasTexture;
   /** How many users per cohort receive a glow. */
   private readonly leaderCount = 3;

   private readonly tintVoter = '#5aa9e6';
   private readonly tintAuthor = '#f0a35e';
   private readonly lovedColor = this.cssVar('--bs-success', '#198754');
   private readonly hatedColor = this.cssVar('--bs-danger', '#dc3545');
   private readonly engagedColor = '#ffd24a';
   // Mutual-sentiment overlay: bold tubes between users who vote each other the
   // same way — green when they upvote each other, red when they downvote.
   private readonly mutualLoveColor = '#2ee06a';
   private readonly mutualHateColor = '#ff3838';
   /** Show only the strongest love/hate relations: top-N pairs per color. */
   private readonly mutualPairCap = 2;
   private bridgeGroup?: Group;
   private bridgeTubes: Mesh[] = [];

   // Leiden communities: computed in a worker on first use and cached per graph; shown as a colored halo behind
   // every node (one Points draw call) and a faint hull around each larger community.
   protected readonly clustersOn = signal(false);
   protected readonly campsOn = signal(false);
   protected readonly campColors = CAMP_COLORS;
   protected readonly clusterComputing = signal(false);
   private readonly clustering = signal<Clustering | null>(null);
   /** Graph a clustering job is running for, so a toggle does not start a duplicate one. */
   private clusterPendingFor: VoteRelationGraph | null = null;
   private clusterGroup?: Group;
   private clusterHullGeometry?: SphereGeometry;
   /** Base layout rearranged into one island per community, for the base layout and clustering it came from. */
   private separatedLayout: {
      base: Map<string, Vector3>;
      clustering: Clustering;
      positions: Map<string, Vector3>;
   } | null = null;
   /** The separation job running. */
   private separationPending: { base: Map<string, Vector3>; clustering: Clustering } | null = null;
   /** Whether the drawn graph uses the separated layout, so toggling knows when to reframe the camera. */
   private showingSeparated = false;
   private drawnGraph: VoteRelationGraph | null = null;
   /** Bumped on every teardown so late avatar loads skip textures that are gone. */
   private graphGeneration = 0;
   private readonly avatarLoads = new Map<string, Promise<HTMLImageElement | null>>();
   /** The camps of the drawn graph as groups: the two camps and whoever belongs to neither. */
   private readonly campClustering = computed<Clustering | null>(() => {
      const camps = this.camps();
      if (!camps?.split) return null;
      const graph = this.activeGraph();
      const campOf = new Map<string, number>(
         camps.camps.flatMap((members, camp) => members.map((id) => [id, camp] as const)),
      );
      const groups = graph.nodeIds.map((id) => campOf.get(id) ?? 2);
      // A camp can be missing from the drawn graph; groups are numbered without gaps.
      const present = [0, 1, 2].filter((group) => groups.includes(group));
      const membership = Int32Array.from(groups, (group) => present.indexOf(group));
      const sizes = present.map((group) => groups.filter((g) => g === group).length);
      return {
         graph,
         byId: new Map(graph.nodeIds.map((id, i) => [id, membership[i]])),
         result: { membership, sizes, modularity: 0 },
         colors: present.map((group) => CAMP_COLORS[group] ?? CLUSTER_OTHER_COLOR),
      };
   });
   /** The clustering of the drawn graph while clusters or camps are on; null otherwise. */
   protected readonly activeClustering = computed(() => {
      if (this.campsOn()) return this.campClustering();
      const clustering = this.clustering();
      return this.clustersOn() && clustering?.graph === this.activeGraph() ? clustering : null;
   });
   /** Unique per chart: several chat cards can be on screen at once. */
   protected readonly qHelpId = `g3-q-help-${nextChartId++}`;
   /** How strongly the users split into groups, by modularity; the meter in the summary uses the same bands. */
   protected readonly modularityLevels = [
      {
         key: 'weak',
         below: 0.3,
         range: '0–0,3',
         label: 'gyenge',
         hint: 'alig van csoportosulás, mindenki mindenkivel',
      },
      {
         key: 'medium',
         below: 0.5,
         range: '0,3–0,5',
         label: 'közepes',
         hint: 'kirajzolódó, de átjárható csoportok',
      },
      { key: 'strong', below: 0.7, range: '0,5–0,7', label: 'erős', hint: 'jól elkülönülő közösségek' },
      {
         key: 'very-strong',
         below: Infinity,
         range: '0,7–1',
         label: 'nagyon erős',
         hint: 'szinte zárt buborékok',
      },
   ];
   protected readonly clusterSummary = computed(() => {
      const clustering = this.activeClustering();
      if (!clustering || this.campsOn()) return null;
      const { sizes, modularity } = clustering.result;
      const q = Math.max(0, Math.min(1, modularity));
      return {
         count: sizes.length,
         major: sizes.filter((size) => size >= CLUSTER_MIN_SIZE).length,
         modularity: modularity.toFixed(2).replace('.', ','),
         percent: q * 100,
         level: this.modularityLevels.find((level) => q < level.below) ?? this.modularityLevels.at(-1)!,
      };
   });
   protected readonly campSummary = computed(() => {
      const camps = this.camps();
      if (!this.campsOn() || !camps?.split) return null;
      return { a: camps.camps[0].length, b: camps.camps[1].length };
   });
   protected readonly hoveredCluster = computed(() => {
      const node = this.hovered();
      const clustering = this.activeClustering();
      if (!node || !clustering) return null;
      const index = clustering.byId.get(node.id);
      if (index === undefined) return null;
      const color = this.clusterColor(index, clustering);
      const camp = CAMP_COLORS.indexOf(color);
      const label = !this.campsOn()
         ? `#${index + 1} klaszter (${clustering.result.sizes[index]})`
         : camp < 0
           ? 'Egyik tábor sem'
           : `${camp === 0 ? 'A' : 'B'} tábor`;
      return { label, color };
   });

   constructor() {
      afterNextRender(() => this.init());

      effect(() => {
         const forumId = this.forumId();
         const days = this.daysBack();
         const relations = this.relations();
         untracked(() => (relations ? this.showOwn(relations) : this.loadOwn(forumId, days)));
      });

      effect(() => {
         this.activeGraph();
         this.activeNames();
         if (this.ready()) {
            // New data always needs a fresh layout; settings are tracked by their own effects.
            untracked(() => {
               this.cachedLayout = null;
               // Live updates of the page's relations keep the user's camera.
               this.rebuild(this.relations() !== null && this.hasData());
            });
         }
      });

      // New camps of the drawn graph; a new graph is rebuilt by the effect above anyway.
      effect(() => {
         this.campClustering();
         untracked(() => {
            if (this.ready() && this.campsOn() && this.drawnGraph === this.activeGraph()) {
               this.rebuild(true, false);
            }
         });
      });

      effect(() => {
         const on = this.autoRotate();
         untracked(() => {
            if (!this.controls) return;
            this.controls.autoRotate = on;
            this.controls.autoRotateSpeed = 1.5;
            if (on) this.requestRender();
         });
      });

      effect(() => {
         this.clusterCliques();
         untracked(() => {
            if (this.ready()) this.rebuild(true);
         });
      });

      effect(() => {
         this.bridgeLovedHated();
         untracked(() => {
            if (this.ready() && this.graphGroup) this.updateHighlights();
         });
      });

      // Line length and thickness only: the cached layout keeps the nodes in place.
      effect(() => {
         this.badgeDistance();
         this.edgeThickness();
         this.countInfluence();
         untracked(() => {
            if (this.ready()) this.rebuild(true, false);
         });
      });

      this.destroyRef.onDestroy(() => this.dispose());
   }

   /** Self-loading mode (`forumId` set): fetches the forum relations and the names of everyone in them. */
   private loadOwn(forumId: string | null, days: number): void {
      this.ownSubscription?.unsubscribe();
      this.ownSubscription = undefined;
      this.ownRelations.set(null);
      this.ownNames.set({});
      if (!forumId) return;
      this.ownSubscription = this.voteService
         .getForumVoteRelations(forumId, days)
         .pipe(monitorSignal(this.ownMonitor), takeUntilDestroyed(this.destroyRef))
         .subscribe((relations) => {
            this.ownRelations.set(relations);
            // Names for everyone in the unfiltered graph, so the votes / replies toggles need no new request.
            const ids = buildForumRelationGraph(relations, undefined, this.connectionLimit()).nodeIds;
            if (ids.length === 0) return;
            this.userDataService
               .getBulkUserInfo(ids)
               .pipe(takeUntilDestroyed(this.destroyRef))
               .subscribe((users) => {
                  // Drop late names of a forum or window that has been replaced meanwhile.
                  if (this.ownRelations() === relations) this.ownNames.set(buildNameLookup(users));
               });
         });
   }

   /** `relations` mode: shows the new relations once the names of everyone in them arrived. */
   private showOwn(relations: RelationMaps): void {
      this.ownSubscription?.unsubscribe();
      const ids = buildForumRelationGraph(relations, undefined, this.connectionLimit()).nodeIds;
      const names = (ids.length ? this.userDataService.getBulkUserInfo(ids) : of([])).pipe(
         catchError(() => of([])),
      );
      // Only the first load shows the loading state; updates keep the current graph meanwhile.
      this.ownSubscription = (this.ownRelations() ? names : names.pipe(monitorSignal(this.ownMonitor)))
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((users) => {
            this.ownNames.set(buildNameLookup(users));
            this.ownRelations.set(relations);
         });
   }

   /** Toggles votes or replies in self-managed mode; the last shown kind cannot be switched off. */
   public toggleOwnFilter(kind: 'votes' | 'replies'): void {
      const votes = this.ownShowVotes();
      const replies = this.ownShowReplies();
      if (kind === 'votes' && !(votes && !replies)) this.ownShowVotes.set(!votes);
      if (kind === 'replies' && !(replies && !votes)) this.ownShowReplies.set(!replies);
   }

   private init(): void {
      const canvas = this.canvas().nativeElement;
      const wrap = this.wrap().nativeElement;

      this.zone.runOutsideAngular(() => {
         const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
         renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
         const scene = new Scene();
         const camera = new PerspectiveCamera(45, 1, 0.1, 4000);

         const controls = new OrbitControls(camera, canvas);
         controls.enableDamping = false;
         controls.addEventListener('change', () => this.requestRender());

         this.renderer = renderer;
         this.scene = scene;
         this.camera = camera;
         this.controls = controls;

         canvas.addEventListener('pointermove', this.onPointerMove);
         canvas.addEventListener('pointerleave', this.onPointerLeave);
         canvas.addEventListener('pointerdown', this.onPointerDown);
         canvas.addEventListener('pointerup', this.onPointerUp);

         const observer = new ResizeObserver(() => this.resize());
         observer.observe(wrap);
         this.destroyRef.onDestroy(() => observer.disconnect());

         this.resize();
      });

      this.ready.set(true);

      // Apply a persisted auto-rotate preference now that controls exist.
      if (this.autoRotate() && this.controls) {
         this.controls.autoRotate = true;
         this.controls.autoRotateSpeed = 1.5;
      }
      this.rebuild();
      if (this.autoRotate()) this.requestRender();

      document.addEventListener('fullscreenchange', this.onFsChange);
      document.addEventListener('webkitfullscreenchange', this.onFsChange);
   }

   private rebuild(preserveCamera = false, relayout = true): void {
      const scene = this.scene;
      const camera = this.camera;
      const controls = this.controls;
      if (!scene || !camera || !controls) {
         return;
      }

      this.disposeGraph();

      const graph = this.activeGraph();
      this.drawnGraph = graph;
      this.hasData.set(graph.edges.length > 0);
      if (graph.edges.length === 0) {
         this.requestRender();
         return;
      }

      const nodes = this.buildNodes(graph);
      this.meshNodes = nodes;
      const base = relayout || !this.cachedLayout ? this.layout(graph) : this.cachedLayout;
      this.cachedLayout = base;
      // With clusters on, the communities are drawn as separate islands once the worker has arranged them.
      const clustering = this.activeClustering();
      const separated = this.separatedFor(base, clustering);
      this.showingSeparated = !!separated;
      // Scaling the settled layout stretches every line without a new force simulation.
      const spread = this.badgeDistance();
      const positions = new Map<string, Vector3>();
      (separated ?? base).forEach((p, id) => positions.set(id, p.clone().multiplyScalar(spread)));
      this.nodePositions = new Map(positions);
      this.nodeList.set(nodes.map((n) => ({ id: n.id, name: n.name })));
      const maxTotal = Math.max(1, ...nodes.map((n) => n.total));
      const maxWeight = Math.max(1, ...graph.edges.flatMap((e) => [e.up, e.down, e.reply]));

      const group = new Group();

      // Nodes. A single thread's graph is small, so its badges are drawn bigger and framed closer.
      const nodeScale = this.relations() ? 1.8 : 1;
      for (const node of nodes) {
         const pos = positions.get(node.id)!;
         const scale = nodeScale * (1.5 + 2.1 * Math.sqrt(node.total / maxTotal));
         const ring = clustering
            ? this.clusterColor(clustering.byId.get(node.id) ?? -1, clustering)
            : node.outWeight >= node.inWeight
              ? this.tintVoter
              : this.tintAuthor;
         this.addNode(group, node, pos, scale, ring, !!clustering);
      }

      // Directed edges (actor → recipient).
      // Up/down votes are offset horizontally; replies are offset vertically
      // so all three strands remain visible when they share the same pair.
      for (const edge of graph.edges) {
         const from = positions.get(edge.from);
         const to = positions.get(edge.to);
         if (!from || !to) {
            continue;
         }
         const axis = new Vector3().subVectors(to, from).normalize();
         let perp = new Vector3().crossVectors(axis, new Vector3(0, 1, 0));
         if (perp.lengthSq() < 1e-4) {
            perp = new Vector3(1, 0, 0);
         }
         perp.normalize().multiplyScalar(0.5);

         // Vertical offset for reply strand (perpendicular to both axis and perp).
         let perp2 = new Vector3().crossVectors(axis, perp);
         if (perp2.lengthSq() < 1e-4) {
            perp2 = new Vector3(0, 1, 0);
         }
         perp2.normalize().multiplyScalar(0.5);

         if (edge.up > 0) {
            const e = this.addEdge(
               group,
               from.clone().add(perp),
               to.clone().add(perp),
               edge.up,
               maxWeight,
               this.upColor,
            );
            if (e) this.edges.push({ ...e, fromId: edge.from, toId: edge.to, color: this.upColor });
         }
         if (edge.down > 0) {
            const e = this.addEdge(
               group,
               from.clone().sub(perp),
               to.clone().sub(perp),
               edge.down,
               maxWeight,
               this.downColor,
            );
            if (e) this.edges.push({ ...e, fromId: edge.from, toId: edge.to, color: this.downColor });
         }
         if (edge.reply > 0) {
            const e = this.addEdge(
               group,
               from.clone().add(perp2),
               to.clone().add(perp2),
               edge.reply,
               maxWeight,
               this.replyColor,
            );
            if (e) this.edges.push({ ...e, fromId: edge.from, toId: edge.to, color: this.replyColor });
         }
      }

      scene.add(group);
      this.graphGroup = group;
      this.selectionGroup = new Group();
      group.add(this.selectionGroup);
      this.leaderGroup = new Group();
      group.add(this.leaderGroup);
      this.bridgeGroup = new Group();
      group.add(this.bridgeGroup);
      this.updateHighlights();
      this.updateLeaderGlows();
      this.updateClusters();

      // Frame the camera around the laid-out cloud. Skipped on an in-place
      // relayout (e.g. toggling cliques) so the user keeps their current view.
      const bound = new Vector3();
      positions.forEach((p) => bound.max(new Vector3(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))));
      const extent = Math.max(bound.length(), 10);
      // A portrait canvas (phones) needs more distance to fit the cloud's width.
      const distance = extent * (this.relations() ? 1.7 / Math.min(1, camera.aspect) : 2.2) + 8;
      camera.far = distance * 8;
      camera.updateProjectionMatrix();
      if (!preserveCamera) {
         controls.target.set(0, 0, 0);
         camera.position.set(extent * 0.3, extent * 0.5, distance);
      }
      controls.update();
      this.requestRender();
   }

   private buildNodes(graph: VoteRelationGraph): MeshNode[] {
      const names = this.activeNames();
      const inW: Record<string, number> = {};
      const outW: Record<string, number> = {};
      const replyOut: Record<string, number> = {};
      const replyIn: Record<string, number> = {};
      const upIn: Record<string, number> = {};
      const downIn: Record<string, number> = {};
      for (const edge of graph.edges) {
         outW[edge.from] = (outW[edge.from] ?? 0) + edge.total;
         inW[edge.to] = (inW[edge.to] ?? 0) + edge.total;
         replyOut[edge.from] = (replyOut[edge.from] ?? 0) + edge.reply;
         replyIn[edge.to] = (replyIn[edge.to] ?? 0) + edge.reply;
         upIn[edge.to] = (upIn[edge.to] ?? 0) + edge.up;
         downIn[edge.to] = (downIn[edge.to] ?? 0) + edge.down;
      }
      return graph.nodeIds.map((id) => {
         const entry = names[id];
         return {
            id,
            name: entry?.name || id,
            userName: entry?.userName,
            inWeight: inW[id] ?? 0,
            outWeight: outW[id] ?? 0,
            replyOut: replyOut[id] ?? 0,
            replyIn: replyIn[id] ?? 0,
            upIn: upIn[id] ?? 0,
            downIn: downIn[id] ?? 0,
            total: graph.weightById[id] ?? 0,
         };
      });
   }

   /** 3D force-directed layout shared with the replay view (see layout-core). */
   private layout(graph: VoteRelationGraph): Map<string, Vector3> {
      const ids = graph.nodeIds;
      const indexOf = new Map<string, number>(ids.map((id, i) => [id, i]));
      // When clique mode is on, upvote edges pull harder so users who vote
      // each other up collapse into tight clusters.
      const cluster = this.clusterCliques();
      const maxUp = cluster ? Math.max(1, ...graph.edges.map((e) => e.up)) : 1;

      const edgePairs: number[] = [];
      const weights: number[] = [];
      for (const edge of graph.edges) {
         const a = indexOf.get(edge.from);
         const b = indexOf.get(edge.to);
         if (a === undefined || b === undefined) {
            continue;
         }
         edgePairs.push(a, b);
         weights.push(cluster && edge.up > 0 ? 1 + 3 * Math.sqrt(edge.up / maxUp) : 1);
      }

      const { positions } = computeLayout(ids.length, Int32Array.from(edgePairs), Float32Array.from(weights));
      const pos = new Map<string, Vector3>();
      ids.forEach((id, i) => {
         pos.set(id, new Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]));
      });
      return pos;
   }

   private addNode(
      group: Group,
      node: MeshNode,
      position: Vector3,
      scale: number,
      ring: string,
      boldRing: boolean,
   ): void {
      const canvas = this.nodeCanvas(node.name, ring, boldRing, null);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true }));
      sprite.position.copy(position);
      sprite.scale.set(scale, scale, 1);
      group.add(sprite);
      this.pickables.push({ sprite, node });
      if (node.userName) {
         const generation = this.graphGeneration;
         this.avatar(node.userName).then((img) => {
            // The graph has been rebuilt (and this texture disposed) while the avatar was loading.
            if (!img || generation !== this.graphGeneration) return;
            this.nodeCanvas(node.name, ring, boldRing, img, canvas);
            texture.needsUpdate = true;
            this.requestRender();
         });
      }
   }

   private addEdge(
      group: Group,
      from: Vector3,
      to: Vector3,
      weight: number,
      maxWeight: number,
      color: string,
   ): { shaft: Mesh; arrow: Mesh; from: Vector3; to: Vector3 } | null {
      const dir = new Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) {
         return null;
      }
      const ndir = dir.clone().normalize();
      const up = new Vector3(0, 1, 0);
      const shaftRadius =
         (0.01 + 0.1 * edgeCountFactor(weight, maxWeight, this.countInfluence())) * this.edgeThickness();

      const gap = 1.0;
      const coneHeight = Math.min(len * 0.35, 0.55 + shaftRadius * 1.4);
      const coneRadius = Math.max(shaftRadius * 1.8, coneHeight * 0.44);
      const tip = to.clone().addScaledVector(ndir, -gap);
      const base = tip.clone().addScaledVector(ndir, -coneHeight);

      const shaftLen = Math.max(0.05, from.distanceTo(base));
      const shaft = new Mesh(
         new CylinderGeometry(shaftRadius, shaftRadius, shaftLen, 8, 1, true),
         new MeshBasicMaterial({ color, transparent: true, opacity: 0.62 }),
      );
      shaft.position.copy(from.clone().lerp(base, 0.5));
      shaft.quaternion.setFromUnitVectors(up, ndir);
      group.add(shaft);

      const arrow = new Mesh(
         new ConeGeometry(coneRadius, coneHeight, 12),
         new MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
      );
      arrow.position.copy(base.clone().lerp(tip, 0.5));
      arrow.quaternion.setFromUnitVectors(up, ndir);
      group.add(arrow);
      return { shaft, arrow, from: from.clone(), to: base.clone() };
   }

   /**
    * Paints a node badge — the avatar, or the initial on a dark disc — inside a colored ring, into `target` or a
    * new canvas. `boldRing` draws the wider ring of the cluster coloring.
    */
   private nodeCanvas(
      name: string,
      ring: string,
      boldRing: boolean,
      img: HTMLImageElement | null,
      target?: HTMLCanvasElement,
   ): HTMLCanvasElement {
      const size = 128;
      const canvas = target ?? document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const cx = size / 2;
      const ringWidth = boldRing ? 13 : 7;
      ctx.clearRect(0, 0, size, size);
      if (img) {
         ctx.save();
         ctx.beginPath();
         ctx.arc(cx, cx, cx - 6, 0, Math.PI * 2);
         ctx.clip();
         ctx.drawImage(img, 0, 0, size, size);
         ctx.restore();
         ctx.lineWidth = ringWidth;
         ctx.strokeStyle = ring;
         ctx.beginPath();
         ctx.arc(cx, cx, cx - 4 - ringWidth / 2, 0, Math.PI * 2);
         ctx.stroke();
         return canvas;
      }
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 6, 0, Math.PI * 2);
      ctx.fillStyle = ring;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 6 - (boldRing ? 10 : 4), 0, Math.PI * 2);
      ctx.fillStyle = '#1f2429';
      ctx.fill();
      ctx.fillStyle = '#f5f5f5';
      ctx.font = '600 56px manrope, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((name.trim()[0] || '?').toUpperCase(), cx, cx + 2);
      return canvas;
   }

   /**
    * Loads an avatar once per component, so rebuilds (cluster toggle, spacing changes) repaint from memory instead
    * of refetching. Resolves null when it fails or would taint the canvas.
    */
   private avatar(userName: string): Promise<HTMLImageElement | null> {
      let load = this.avatarLoads.get(userName);
      if (!load) {
         load = new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
               try {
                  const probe = document.createElement('canvas');
                  probe.width = probe.height = 1;
                  const ctx = probe.getContext('2d')!;
                  ctx.drawImage(img, 0, 0, 1, 1);
                  ctx.getImageData(0, 0, 1, 1);
                  resolve(img);
               } catch {
                  resolve(null); // tainted — keep the initials tile
               }
            };
            img.onerror = () => resolve(null);
            // Proxied through our own origin (Caddy /avatars) so the texture is CORS-clean and WebGL can use it.
            img.src = `/avatars/${encodeURIComponent(userName)}.jpg`;
         });
         this.avatarLoads.set(userName, load);
      }
      return load;
   }

   private resize(): void {
      if (!this.renderer || !this.camera) {
         return;
      }
      const { clientWidth, clientHeight } = this.wrap().nativeElement;
      if (!clientWidth || !clientHeight) {
         return;
      }
      this.renderer.setSize(clientWidth, clientHeight, false);
      this.camera.aspect = clientWidth / clientHeight;
      this.camera.updateProjectionMatrix();
      this.requestRender();
   }

   private requestRender(): void {
      if (this.frame || this.selectAnimFrame) {
         return;
      }
      this.frame = requestAnimationFrame(() => {
         this.frame = 0;
         if (this.renderer && this.scene && this.camera) {
            if (this.autoRotate()) this.controls?.update();
            this.renderer.render(this.scene, this.camera);
            if (this.autoRotate()) this.requestRender();
         }
      });
   }

   private readonly onPointerMove = (event: PointerEvent) => {
      if (event.buttons) {
         const dx = event.clientX - this.pointerDownPos.x;
         const dy = event.clientY - this.pointerDownPos.y;
         if (dx * dx + dy * dy > 9) this.isDragging = true;
         return;
      }
      const rect = this.canvas().nativeElement.getBoundingClientRect();
      this.pointer.set(
         ((event.clientX - rect.left) / rect.width) * 2 - 1,
         -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const node = this.pick();
      this.canvas().nativeElement.style.cursor = node ? 'pointer' : 'grab';
      const pos = { x: event.clientX - rect.left + 12, y: event.clientY - rect.top + 12 };
      if (node !== this.hovered()) {
         this.zone.run(() => {
            this.hovered.set(node);
            this.hoverPos.set(pos);
         });
      } else if (node) {
         this.zone.run(() => this.hoverPos.set(pos));
      }
   };

   private readonly onPointerLeave = () => {
      if (this.hovered()) {
         this.zone.run(() => this.hovered.set(null));
      }
   };

   private readonly onPointerDown = (event: PointerEvent) => {
      this.pointerDownPos = { x: event.clientX, y: event.clientY };
      this.isDragging = false;
   };

   private readonly onPointerUp = (event: PointerEvent) => {
      if (event.button !== 0 || this.isDragging) return;
      const rect = this.canvas().nativeElement.getBoundingClientRect();
      this.pointer.set(
         ((event.clientX - rect.left) / rect.width) * 2 - 1,
         -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const node = this.pick();
      this.selectedNodeId = node?.id ?? null;
      this.updateHighlights();
   };

   private pick(): MeshNode | null {
      if (!this.camera || this.pickables.length === 0) {
         return null;
      }
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(this.pickables.map((p) => p.sprite))[0];
      if (!hit) {
         return null;
      }
      return this.pickables.find((p) => p.sprite === hit.object)?.node ?? null;
   }

   private disposeGraph(): void {
      this.graphGeneration++;
      this.clearClusterVisuals();
      this.stopSelectAnimation();
      this.clearSelectionDecorations();
      this.clearLeaderGlows();
      this.selectionGroup = undefined;
      this.leaderGroup = undefined;
      if (this.graphGroup && this.scene) {
         this.scene.remove(this.graphGroup);
      }
      this.graphGroup?.traverse((object) => {
         if (object instanceof Mesh) {
            object.geometry.dispose();
            (object.material as MeshBasicMaterial).dispose();
         } else if (object instanceof Sprite) {
            object.material.map?.dispose();
            object.material.dispose();
         }
      });
      this.graphGroup = undefined;
      this.pickables = [];
      this.edges = [];
      this.clearBridgeTubes();
      this.bridgeGroup = undefined;
      cancelAnimationFrame(this.flyFrame);
      this.flyFrame = 0;
      this.nodePositions.clear();
      this.nodeList.set([]);
      this.selectedNodeId = null;
   }

   private dispose(): void {
      cancelAnimationFrame(this.frame);
      cancelAnimationFrame(this.flyFrame);
      this.stopSelectAnimation();
      const canvas = this.canvas().nativeElement;
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerleave', this.onPointerLeave);
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      document.removeEventListener('fullscreenchange', this.onFsChange);
      document.removeEventListener('webkitfullscreenchange', this.onFsChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => void 0);
      this.disposeGraph();
      this.ringTexture?.dispose();
      this.dotTexture?.dispose();
      this.glowTexture?.dispose();
      this.clusterHullGeometry?.dispose();
      this.ownSubscription?.unsubscribe();
      this.controls?.dispose();
      this.renderer?.dispose();
   }

   // ---- Fullscreen --------------------------------------------------------

   public toggleFullscreen(): void {
      if (this.isFullscreen()) {
         if (this.fakeFullscreen()) {
            this.fakeFullscreen.set(false);
            this.isFullscreen.set(false);
            setTimeout(() => this.resize());
         } else {
            const docEx = document as Document & { webkitExitFullscreen?: () => void };
            if (document.exitFullscreen) {
               document.exitFullscreen().catch(() => void 0);
            } else {
               docEx.webkitExitFullscreen?.();
            }
         }
      } else {
         const el = this.wrap().nativeElement;
         const elEx = el as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
         const req = el.requestFullscreen?.bind(el) ?? elEx.webkitRequestFullscreen?.bind(elEx);
         if (req) {
            req().catch(() => {
               this.zone.run(() => {
                  this.fakeFullscreen.set(true);
                  this.isFullscreen.set(true);
                  setTimeout(() => this.resize());
               });
            });
         } else {
            this.fakeFullscreen.set(true);
            this.isFullscreen.set(true);
            setTimeout(() => this.resize());
         }
      }
   }

   private readonly onFsChange = () => {
      const docEx = document as Document & { webkitFullscreenElement?: Element };
      const active = !!(document.fullscreenElement || docEx.webkitFullscreenElement);
      if (!active && this.isFullscreen() && !this.fakeFullscreen()) {
         this.zone.run(() => {
            this.isFullscreen.set(false);
            setTimeout(() => this.resize());
         });
      }
      if (active && !this.isFullscreen()) {
         this.zone.run(() => this.isFullscreen.set(true));
      }
   };

   // ---- View settings modal -----------------------------------------------

   public openSettings(): void {
      // Native fullscreen only shows the wrapper element, which would hide the body-level modal.
      if (this.isFullscreen() && !this.fakeFullscreen() && document.exitFullscreen) {
         document.exitFullscreen().catch(() => void 0);
      }
      this.modalWindowService.showModalWindow<InteractionViewSettingsComponent>(
         InteractionViewSettingsComponent,
         { variant: 'mesh' },
         'md',
         'Megjelenítés beállításai',
      );
   }

   // ---- Search + zoom -----------------------------------------------------

   public onSearchInput(event: Event): void {
      this.searchQuery.set((event.target as HTMLInputElement).value);
      this.updateHighlights();
   }

   public clearSearch(): void {
      this.searchQuery.set('');
      this.updateHighlights();
   }

   public selectSearchResult(id: string): void {
      this.selectedNodeId = id;
      this.updateHighlights();
      const pos = this.nodePositions.get(id);
      if (pos) this.flyTo(pos);
   }

   private updateHighlights(): void {
      const sel = this.selectedNodeId;
      const q = this.searchQuery().toLowerCase().trim();

      // Clear any mutual-sentiment tubes; the bridge branch rebuilds them.
      this.clearBridgeTubes();

      // Resolve the active emphasis into a set of lit nodes (null = everyone
      // lit) and a per-edge predicate for which lines stay fully drawn.
      // Precedence: an explicit selection, then search, then the mutual
      // love/hate view, then the default (nothing dimmed).
      let litNodes: Set<string> | null;
      let edgeLit: (edge: Edge) => boolean;

      if (sel) {
         // Keep the selected user and everyone they interact with lit.
         const matched = new Set([sel]);
         for (const edge of this.edges) {
            if (edge.fromId === sel) matched.add(edge.toId);
            else if (edge.toId === sel) matched.add(edge.fromId);
         }
         litNodes = matched;
         edgeLit = (edge) => edge.fromId === sel || edge.toId === sel;
      } else if (q) {
         const matched = new Set(
            this.nodeList()
               .filter((n) => n.name.toLowerCase().includes(q) || n.id.toLowerCase().includes(q))
               .map((n) => n.id),
         );
         litNodes = matched;
         edgeLit = (edge) => matched.has(edge.fromId) || matched.has(edge.toId);
      } else if (this.bridgeLovedHated()) {
         // Draw bold tubes between users who vote each other the same way:
         // green for mutual upvotes, red for mutual downvotes. All original
         // edges are dimmed so the overlay stands out.
         const matched = this.buildMutualTubes();
         litNodes = matched;
         edgeLit = () => false;
      } else {
         litNodes = null;
         edgeLit = () => true;
      }

      for (const { sprite, node } of this.pickables) {
         sprite.material.opacity = !litNodes || litNodes.has(node.id) ? 1 : 0.12;
      }
      for (const edge of this.edges) {
         const visible = edgeLit(edge);
         (edge.shaft.material as MeshBasicMaterial).opacity = visible ? 0.62 : 0.05;
         (edge.arrow.material as MeshBasicMaterial).opacity = visible ? 0.9 : 0.05;
      }
      this.updateSelectionDecorations();
      this.requestRender();
   }

   /**
    * Builds the sentiment overlay tubes and returns the users they touch.
    * Green tubes mark the pairs exchanging the most upvotes (loving each other),
    * red tubes the pairs exchanging the most downvotes (hating each other).
    * Votes in either direction count; only the strongest `mutualPairCap` pairs
    * per color are drawn so the view stays legible.
    */
   private buildMutualTubes(): Set<string> {
      type IPairAgg = {
         a: string;
         b: string;
         up: number;
         down: number;
      };
      // Fold both directions of every pair into one aggregate from the raw
      // graph edges, which carry the real up/down vote counts.
      const pairs = new Map<string, IPairAgg>();
      for (const edge of this.activeGraph().edges) {
         if (edge.from === edge.to) continue;
         const [a, b] = edge.from < edge.to ? [edge.from, edge.to] : [edge.to, edge.from];
         const key = `${a}\u0000${b}`;
         let agg = pairs.get(key);
         if (!agg) {
            agg = { a, b, up: 0, down: 0 };
            pairs.set(key, agg);
         }
         agg.up += edge.up;
         agg.down += edge.down;
      }

      const loveList = [...pairs.values()].filter((p) => p.up > 0);
      const hateList = [...pairs.values()].filter((p) => p.down > 0);
      loveList.sort((x, y) => y.up - x.up).splice(this.mutualPairCap);
      hateList.sort((x, y) => y.down - x.down).splice(this.mutualPairCap);

      const matched = new Set<string>();
      const draw = (list: IPairAgg[], color: string, offset: number) => {
         for (const agg of list) {
            const from = this.nodePositions.get(agg.a);
            const to = this.nodePositions.get(agg.b);
            if (!from || !to) continue;
            const tube = this.makeBridgeTube(from, to, color, offset);
            if (!tube) continue;
            this.bridgeGroup?.add(tube);
            this.bridgeTubes.push(tube);
            matched.add(agg.a);
            matched.add(agg.b);
         }
      };
      // Nudge the red tube sideways so a pair strong in both still shows both.
      draw(loveList, this.mutualLoveColor, 0);
      draw(hateList, this.mutualHateColor, 0.5);
      return matched;
   }

   private makeBridgeTube(from: Vector3, to: Vector3, color: string, offset = 0): Mesh | null {
      const dir = new Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) return null;
      const ndir = dir.clone().normalize();
      const geometry = new CylinderGeometry(0.32, 0.32, len, 12, 1, true);
      const material = new MeshBasicMaterial({
         color,
         transparent: true,
         opacity: 0.95,
         depthTest: false, // always visible, never hidden behind nodes
         depthWrite: false,
      });
      const tube = new Mesh(geometry, material);
      const mid = from.clone().lerp(to, 0.5);
      if (offset) {
         let perp = new Vector3().crossVectors(ndir, new Vector3(0, 1, 0));
         if (perp.lengthSq() < 1e-4) perp = new Vector3(1, 0, 0);
         mid.addScaledVector(perp.normalize(), offset);
      }
      tube.position.copy(mid);
      tube.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), ndir);
      tube.renderOrder = 3;
      return tube;
   }

   private clearBridgeTubes(): void {
      for (const tube of this.bridgeTubes) {
         this.bridgeGroup?.remove(tube);
         tube.geometry.dispose();
         (tube.material as MeshBasicMaterial).dispose();
      }
      this.bridgeTubes = [];
   }

   /**
    * Draws a pulsing circle around the selected user and each partner, and
    * seeds dots that stream along every line touching the selection.
    * Rebuilt from scratch whenever the selection changes.
    */
   private updateSelectionDecorations(): void {
      this.clearSelectionDecorations();
      const sel = this.selectedNodeId;
      const group = this.selectionGroup;
      if (!sel || !group) {
         this.ensureDecorAnimation();
         return;
      }

      const spriteById = new Map(this.pickables.map((p) => [p.node.id, p.sprite]));
      const partnerIds = new Set<string>();
      const connected: Edge[] = [];
      for (const edge of this.edges) {
         if (edge.fromId === sel) {
            connected.push(edge);
            partnerIds.add(edge.toId);
         } else if (edge.toId === sel) {
            connected.push(edge);
            partnerIds.add(edge.fromId);
         }
      }
      partnerIds.delete(sel);

      // Circle on the selected user (white) and on each partner (gold).
      // Partner rings are kept smaller and dimmer so the focused node leads.
      for (const id of [sel, ...partnerIds]) {
         const sprite = spriteById.get(id);
         if (!sprite) continue;
         const isSel = id === sel;
         const ring = this.makeRing(isSel);
         ring.position.copy(sprite.position);
         const base = sprite.scale.x * (isSel ? 1.35 : 1.18);
         ring.userData['baseScale'] = base;
         ring.userData['selected'] = isSel;
         ring.scale.set(base, base, 1);
         group.add(ring);
         this.highlightRings.push(ring);
      }

      // Flow dots along each connecting line.
      for (const edge of connected) {
         const count = Math.max(2, Math.round(edge.from.distanceTo(edge.to) / 6));
         for (let i = 0; i < count; i++) {
            const dot = this.makeDot(edge.color);
            group.add(dot);
            this.flowDots.push({ sprite: dot, from: edge.from, to: edge.to, phase: i / count });
         }
      }

      this.ensureDecorAnimation();
   }

   /**
    * Runs a single rAF loop that animates whatever decorations are live:
    * selection flow-dots + pulsing rings, and the opinion-leader glow halos.
    * It self-terminates once every decoration array is empty.
    */
   private ensureDecorAnimation(): void {
      const active =
         this.flowDots.length ||
         this.highlightRings.length ||
         this.leaderGlows.length ||
         this.bridgeTubes.length;
      if (!active) {
         this.stopSelectAnimation();
         this.requestRender();
         return;
      }
      if (this.selectAnimFrame || !this.renderer || !this.scene || !this.camera) {
         return;
      }
      this.selectClock = performance.now();
      const loop = () => {
         const t = (performance.now() - this.selectClock) / 1000;
         for (const dot of this.flowDots) {
            const frac = (t * 0.4 + dot.phase) % 1;
            dot.sprite.position.lerpVectors(dot.from, dot.to, frac);
            dot.sprite.material.opacity = 0.2 + 0.8 * Math.sin(frac * Math.PI);
         }
         const wave = 0.5 + 0.5 * Math.sin(t * 3);
         const scalePulse = 1 + 0.08 * Math.sin(t * 3);
         for (const ring of this.highlightRings) {
            const base = ring.userData['baseScale'] as number;
            ring.scale.set(base * scalePulse, base * scalePulse, 1);
            // Partner rings glow more softly than the focused (white) ring.
            ring.material.opacity = ring.userData['selected'] ? 0.6 + 0.4 * wave : 0.2 + 0.2 * wave;
         }
         const glowWave = 0.5 + 0.5 * Math.sin(t * 2);
         const glowPulse = 0.92 + 0.08 * Math.sin(t * 2);
         for (const glow of this.leaderGlows) {
            const base = glow.userData['baseScale'] as number;
            const peak = glow.userData['opacity'] as number;
            glow.scale.set(base * glowPulse, base * glowPulse, 1);
            glow.material.opacity = peak * (0.82 + 0.18 * glowWave);
         }
         const bridgeWave = 0.5 + 0.5 * Math.sin(t * 4.5);
         for (const tube of this.bridgeTubes) {
            (tube.material as MeshBasicMaterial).opacity = 0.5 + 0.5 * bridgeWave;
         }
         if (this.autoRotate()) this.controls?.update();
         this.renderer!.render(this.scene!, this.camera!);
         if (
            this.flowDots.length ||
            this.highlightRings.length ||
            this.leaderGlows.length ||
            this.bridgeTubes.length
         ) {
            this.selectAnimFrame = requestAnimationFrame(loop);
         } else {
            this.selectAnimFrame = 0;
         }
      };
      this.selectAnimFrame = requestAnimationFrame(loop);
   }

   private stopSelectAnimation(): void {
      if (this.selectAnimFrame) {
         cancelAnimationFrame(this.selectAnimFrame);
         this.selectAnimFrame = 0;
      }
   }

   private clearSelectionDecorations(): void {
      for (const ring of this.highlightRings) {
         this.selectionGroup?.remove(ring);
         ring.material.dispose();
      }
      for (const dot of this.flowDots) {
         this.selectionGroup?.remove(dot.sprite);
         dot.sprite.material.dispose();
      }
      this.highlightRings = [];
      this.flowDots = [];
   }

   private makeRing(selected: boolean): Sprite {
      if (!this.ringTexture) this.ringTexture = this.buildRingTexture();
      const material = new SpriteMaterial({
         map: this.ringTexture,
         color: selected ? 0xffffff : 0xffcf5c,
         transparent: true,
         depthWrite: false,
      });
      return new Sprite(material);
   }

   private makeDot(color: string): Sprite {
      if (!this.dotTexture) this.dotTexture = this.buildDotTexture();
      const material = new SpriteMaterial({
         map: this.dotTexture,
         color,
         transparent: true,
         depthWrite: false,
      });
      const dot = new Sprite(material);
      dot.scale.set(0.85, 0.85, 1);
      return dot;
   }

   // ---- Leiden communities ------------------------------------------------

   public toggleClusters(): void {
      this.campsOn.set(false);
      this.clustersOn.update((on) => !on);
      this.redrawGroups();
   }

   public toggleCamps(): void {
      this.clustersOn.set(false);
      this.campsOn.update((on) => !on);
      this.redrawGroups();
   }

   private redrawGroups(): void {
      // Reframe only when the drawn layout switches between the plain and the separated arrangement.
      const willSeparate =
         !!this.cachedLayout && !!this.separatedFor(this.cachedLayout, this.activeClustering());
      this.rebuild(willSeparate === this.showingSeparated, false);
   }

   /** The toggle shows a spinner while either worker job is running. */
   private syncClusterComputing(): void {
      this.clusterComputing.set(this.clusterPendingFor !== null || this.separationPending !== null);
   }

   private separatedFor(
      base: Map<string, Vector3>,
      clustering: Clustering | null,
   ): Map<string, Vector3> | null {
      const separated = this.separatedLayout;
      return clustering && separated?.base === base && separated.clustering === clustering
         ? separated.positions
         : null;
   }

   /**
    * Called after every rebuild. With clusters on it draws the community overlay, or — when the communities or
    * their separated layout are not ready for the current graph — starts the worker jobs, which rebuild the chart
    * once both are in.
    */
   private updateClusters(): void {
      this.clearClusterVisuals();
      if ((!this.clustersOn() && !this.campsOn()) || !this.graphGroup) {
         this.requestRender();
         return;
      }
      const graph = this.activeGraph();
      const clustering = this.activeClustering();
      if (!clustering) {
         if (this.clustersOn()) this.requestClustering(graph);
         this.requestRender();
         return;
      }
      const base = this.cachedLayout;
      if (base && !this.separatedFor(base, clustering)) {
         this.requestSeparation(graph, base, clustering);
         return;
      }
      this.drawClusters(clustering);
   }

   private requestClustering(graph: VoteRelationGraph): void {
      if (this.clusterPendingFor === graph) return;
      this.clusterPendingFor = graph;
      this.syncClusterComputing();
      const ids = graph.nodeIds;
      const indexOf = new Map<string, number>(ids.map((id, i) => [id, i]));
      const edges = new Int32Array(graph.edges.length * 2);
      const weights = new Float32Array(graph.edges.length);
      let count = 0;
      for (const edge of graph.edges) {
         const a = indexOf.get(edge.from);
         const b = indexOf.get(edge.to);
         if (a === undefined || b === undefined || a === b) continue;
         edges[count * 2] = a;
         edges[count * 2 + 1] = b;
         // Every interaction (up, down, reply) ties two users together; the vote filters decide which count.
         weights[count++] = edge.total;
      }

      detectCommunities(ids.length, edges.subarray(0, count * 2), weights.subarray(0, count)).then(
         (result) => {
            // A newer graph has started its own job meanwhile.
            if (this.clusterPendingFor !== graph) return;
            this.clusterPendingFor = null;
            this.syncClusterComputing();
            const byId = new Map<string, number>(ids.map((id, i) => [id, result.membership[i]]));
            const colors = result.sizes.map((size, i) =>
               i < CLUSTER_COLORS.length && size >= CLUSTER_MIN_SIZE
                  ? CLUSTER_COLORS[i]
                  : CLUSTER_OTHER_COLOR,
            );
            this.clustering.set({ graph, byId, result, colors });
            // Goes on to the separation job when the chart still shows this graph with clusters on.
            this.updateClusters();
         },
      );
   }

   private requestSeparation(
      graph: VoteRelationGraph,
      base: Map<string, Vector3>,
      clustering: Clustering,
   ): void {
      if (this.separationPending?.base === base && this.separationPending.clustering === clustering) return;
      const job = { base, clustering };
      this.separationPending = job;
      this.syncClusterComputing();
      const ids = graph.nodeIds;
      const positions = new Float32Array(ids.length * 3);
      ids.forEach((id, i) => base.get(id)?.toArray(positions, i * 3));

      separateCommunities(positions, clustering.result.membership, clustering.result.sizes.length).then(
         (out) => {
            if (this.separationPending !== job) return;
            this.separationPending = null;
            this.syncClusterComputing();
            const separated = new Map<string, Vector3>();
            ids.forEach((id, i) =>
               separated.set(id, new Vector3(out[i * 3], out[i * 3 + 1], out[i * 3 + 2])),
            );
            this.separatedLayout = { base, clustering, positions: separated };
            // The arrangement changes completely, so the camera is reframed around it.
            if (this.activeClustering() === clustering && this.cachedLayout === base)
               this.rebuild(false, false);
         },
      );
   }

   /**
    * Draws a halo in the community color behind every node — a single Points object, so thousands of nodes cost
    * one draw call — and a faint sphere around each of the largest communities.
    */
   private drawClusters(clustering: Clustering): void {
      const parent = this.graphGroup;
      if (!parent) return;
      const group = new Group();
      this.clusterGroup = group;
      parent.add(group);

      const { byId, result, colors: groupColors } = clustering;
      const members: Vector3[][] = result.sizes.map(() => []);
      const positions = new Float32Array(this.pickables.length * 3);
      const colors = new Float32Array(this.pickables.length * 3);
      const color = new Color();
      let count = 0;
      for (const { sprite, node } of this.pickables) {
         const index = byId.get(node.id);
         if (index === undefined) continue;
         color.set(this.clusterColor(index, clustering));
         sprite.position.toArray(positions, count * 3);
         color.toArray(colors, count * 3);
         count++;
         members[index].push(sprite.position);
      }

      if (!this.glowTexture) this.glowTexture = this.buildGlowTexture();
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(positions.subarray(0, count * 3), 3));
      geometry.setAttribute('color', new Float32BufferAttribute(colors.subarray(0, count * 3), 3));
      const halos = new Points(
         geometry,
         new PointsMaterial({
            // World-unit point size: about twice an average avatar (a sprite of size s needs s / tan(fov / 2)).
            size: 11,
            sizeAttenuation: true,
            map: this.glowTexture,
            vertexColors: true,
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
         }),
      );
      halos.renderOrder = -1; // behind the avatars
      group.add(halos);

      if (!this.clusterHullGeometry) this.clusterHullGeometry = new SphereGeometry(1, 32, 20);
      members.forEach((points, index) => {
         if (groupColors[index] === CLUSTER_OTHER_COLOR || points.length < CLUSTER_MIN_SIZE) return;
         const center = new Vector3();
         points.forEach((p) => center.add(p));
         center.divideScalar(points.length);
         // Ignore the farthest outliers so one stray member does not blow the hull up over the whole cloud.
         const distances = points.map((p) => p.distanceTo(center)).sort((a, b) => a - b);
         const radius = distances[Math.floor((distances.length - 1) * 0.85)] + 3;
         const hull = new Mesh(
            this.clusterHullGeometry,
            new MeshBasicMaterial({
               color: groupColors[index],
               transparent: true,
               opacity: 0.07,
               depthWrite: false,
               side: FrontSide,
            }),
         );
         hull.position.copy(center);
         hull.scale.setScalar(radius);
         hull.renderOrder = -2;
         group.add(hull);
      });

      this.requestRender();
   }

   private clusterColor(index: number, clustering: Clustering): string {
      return clustering.colors[index] ?? CLUSTER_OTHER_COLOR;
   }

   /** Removes the cluster overlay; the shared hull geometry and glow texture are kept for the next one. */
   private clearClusterVisuals(): void {
      const group = this.clusterGroup;
      if (!group) return;
      group.parent?.remove(group);
      group.traverse((object) => {
         if (object instanceof Points) {
            object.geometry.dispose();
            (object.material as PointsMaterial).dispose();
         } else if (object instanceof Mesh) {
            (object.material as MeshBasicMaterial).dispose();
         }
      });
      this.clusterGroup = undefined;
   }

   // ---- Opinion-leader glow -----------------------------------------------

   public toggleGlowMenu(): void {
      this.glowMenuOpen.update((open) => !open);
   }

   public setGlow(category: GlowCategory | null): void {
      this.glowCategory.set(category);
      this.store.dispatch(new SetVoteGlowCategory(category));
      this.glowMenuOpen.set(false);
      this.updateLeaderGlows();
   }

   /** Top `leaderCount` user ids for a cohort, strongest first, zero scores dropped. */
   private topLeaders(category: Exclude<GlowCategory, 'all'>): string[] {
      const score = (n: MeshNode) =>
         category === 'loved' ? n.upIn : category === 'hated' ? n.downIn : n.total;
      return this.meshNodes
         .map((n) => ({ id: n.id, value: score(n) }))
         .filter((s) => s.value > 0)
         .sort((a, b) => b.value - a.value)
         .slice(0, this.leaderCount)
         .map((s) => s.id);
   }

   /** Rebuilds the leader-glow halos from the current `glowCategory`. */
   private updateLeaderGlows(): void {
      this.clearLeaderGlows();
      const category = this.glowCategory();
      const group = this.leaderGroup;
      if (!category || !group) {
         this.ensureDecorAnimation();
         return;
      }

      const cohorts: Array<[Exclude<GlowCategory, 'all'>, string]> =
         category === 'all'
            ? [
                 ['loved', this.lovedColor],
                 ['hated', this.hatedColor],
                 ['engaged', this.engagedColor],
              ]
            : [[category, this.glowColor(category)]];

      const spriteById = new Map(this.pickables.map((p) => [p.node.id, p.sprite]));
      for (const [cohort, color] of cohorts) {
         for (const id of this.topLeaders(cohort)) {
            const sprite = spriteById.get(id);
            if (!sprite) continue;
            const glow = this.makeGlow(color);
            glow.position.copy(sprite.position);
            const base = sprite.scale.x * 3.4;
            glow.userData['baseScale'] = base;
            glow.userData['opacity'] = 1;
            glow.scale.set(base, base, 1);
            group.add(glow);
            this.leaderGlows.push(glow);
         }
      }

      this.ensureDecorAnimation();
   }

   private glowColor(category: Exclude<GlowCategory, 'all'>): string {
      return category === 'loved'
         ? this.lovedColor
         : category === 'hated'
           ? this.hatedColor
           : this.engagedColor;
   }

   private clearLeaderGlows(): void {
      for (const glow of this.leaderGlows) {
         this.leaderGroup?.remove(glow);
         glow.material.dispose();
      }
      this.leaderGlows = [];
   }

   private makeGlow(color: string): Sprite {
      if (!this.glowTexture) this.glowTexture = this.buildGlowTexture();
      const material = new SpriteMaterial({
         map: this.glowTexture,
         color,
         transparent: true,
         depthWrite: false,
         // Additive blending makes the colored halo read as a true glow
         // against both the dark cloud and the avatars it sits behind.
         blending: AdditiveBlending,
         opacity: 1,
      });
      const glow = new Sprite(material);
      glow.renderOrder = -1; // keep the avatar sprite drawn on top of the halo
      return glow;
   }

   private buildGlowTexture(): CanvasTexture {
      const size = 160;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const cx = size / 2;
      const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.25, 'rgba(255,255,255,0.85)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.4)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cx, cx, 0, Math.PI * 2);
      ctx.fill();
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      return texture;
   }

   private buildRingTexture(): CanvasTexture {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const cx = size / 2;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 9;
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 12, 0, Math.PI * 2);
      ctx.stroke();
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      return texture;
   }

   private buildDotTexture(): CanvasTexture {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const cx = size / 2;
      const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.9)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cx, cx, 0, Math.PI * 2);
      ctx.fill();
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      return texture;
   }

   private flyTo(pos: Vector3): void {
      cancelAnimationFrame(this.flyFrame);
      const camera = this.camera;
      const controls = this.controls;
      const renderer = this.renderer;
      const scene = this.scene;
      if (!camera || !controls || !renderer || !scene) return;

      const startCamPos = camera.position.clone();
      const startTarget = controls.target.clone();
      const offset = startCamPos.clone().sub(startTarget);
      const dist = Math.max(6, Math.min(18, offset.length() * 0.6));
      const endCamPos = pos.clone().addScaledVector(offset.normalize(), dist);

      let t = 0;
      const step = () => {
         t = Math.min(t + 0.05, 1);
         const ease = 1 - (1 - t) ** 3;
         camera.position.lerpVectors(startCamPos, endCamPos, ease);
         controls.target.lerpVectors(startTarget, pos, ease);
         controls.update();
         renderer.render(scene, camera);
         this.flyFrame = t < 1 ? requestAnimationFrame(step) : 0;
      };
      this.flyFrame = requestAnimationFrame(step);
   }

   public zoomIn(): void {
      const camera = this.camera;
      const controls = this.controls;
      if (!camera || !controls) return;
      camera.position.lerp(controls.target, 0.18);
      controls.update();
      this.requestRender();
   }

   public zoomOut(): void {
      const camera = this.camera;
      const controls = this.controls;
      if (!camera || !controls) return;
      const offset = camera.position.clone().sub(controls.target);
      camera.position.copy(controls.target).addScaledVector(offset, 1.22);
      controls.update();
      this.requestRender();
   }

   // ---- Colors + helpers --------------------------------------------------

   private readonly upColor = this.cssVar('--bs-success', '#198754');
   private readonly downColor = this.cssVar('--bs-danger', '#dc3545');
   private readonly replyColor = this.cssVar('--bs-info', '#0dcaf0');

   private cssVar(name: string, fallback: string): string {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
   }
}
