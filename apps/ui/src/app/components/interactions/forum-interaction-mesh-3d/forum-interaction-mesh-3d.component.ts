import {
   ChangeDetectionStrategy,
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
   viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   AdditiveBlending,
   CanvasTexture,
   ConeGeometry,
   CylinderGeometry,
   Group,
   Mesh,
   MeshBasicMaterial,
   PerspectiveCamera,
   Raycaster,
   Scene,
   Sprite,
   SpriteMaterial,
   SRGBColorSpace,
   Vector2,
   Vector3,
   WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import {
   IVoteRelationGraph,
   MIN_MAX_EDGES,
   MAX_MAX_EDGES,
   DEFAULT_MAX_EDGES,
} from '../interaction-relations';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { Store } from '@ngxs/store';
import { VoteState } from '@app/store/vote/vote.state';
import {
   SetVoteAutoRotate,
   SetVoteClusterCliques,
   SetVoteBridgeLovedHated,
   SetVoteGlowCategory,
} from '@app/store/vote/vote.actions';

interface IMeshNode {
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
}

/** Which opinion-leader cohort is currently highlighted with a glow. */
type GlowCategory = 'loved' | 'hated' | 'engaged' | 'all';

interface IPickable {
   sprite: Sprite;
   node: IMeshNode;
}

interface IEdge {
   shaft: Mesh;
   arrow: Mesh;
   fromId: string;
   toId: string;
   /** Shaft endpoints (actor → recipient), used to animate flow dots. */
   from: Vector3;
   to: Vector3;
   color: string;
}

@Component({
   selector: 'regor-forum-interaction-mesh-3d',
   template: `
      <div class="g3-wrap" [class.g3-fakescreen]="fakeFullscreen()" #wrap>
         <canvas #canvas class="g3-canvas"></canvas>

         @if (!hasData() && !loading()) {
            <div class="g3-empty">
               <fa-icon [icon]="['fas', 'inbox']" />
               <span>Nincs megjeleníthető szavazati kapcsolat ebben az időszakban.</span>
            </div>
         }
         @if (loading()) {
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
            </div>
         }

         @if (hasData()) {
            <div class="g3-legend">
               <span><i class="g3-dot g3-up"></i> Upvote</span>
               <span><i class="g3-dot g3-down"></i> Downvote</span>
               <span><i class="g3-dot g3-reply"></i> Válasz</span>
               <span><i class="g3-ring g3-voter"></i> Inkább szavaz</span>
               <span><i class="g3-ring g3-author"></i> Inkább kap</span>
               <span
                  ><fa-icon icon="arrow-right-long" /> A nyíl: szavazó → szerző · vastagság = mennyiség</span
               >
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
                  [class.active]="autoRotate()"
                  [disabled]="ctrlsDisabled()"
                  (click)="toggleAutoRotate()"
                  title="Automatikus forgás"
               >
                  <fa-icon [icon]="['fas', 'rotate']" />
               </button>
               <button
                  type="button"
                  class="g3-ctrl-btn"
                  [class.active]="clusterCliques()"
                  [disabled]="ctrlsDisabled()"
                  (click)="toggleClusterCliques()"
                  title="Klikkek összehúzása (egymásra szavazók közelebb)"
               >
                  <fa-icon [icon]="['fas', 'user-group']" />
               </button>
               <button
                  type="button"
                  class="g3-ctrl-btn"
                  [class.active]="bridgeLovedHated()"
                  [disabled]="ctrlsDisabled()"
                  (click)="toggleBridgeLovedHated()"
                  title="Egymást kölcsönösen fel- (zöld) / leszavazó (piros) párok kiemelése"
               >
                  <fa-icon [icon]="['fas', 'heart-crack']" />
               </button>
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
               <button
                  type="button"
                  class="g3-ctrl-btn"
                  (click)="toggleFullscreen()"
                  [title]="isFullscreen() ? 'Kilépés a teljes képernyőből' : 'Teljes képernyő'"
               >
                  <fa-icon [icon]="['fas', isFullscreen() ? 'compress' : 'expand']" />
               </button>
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
      </div>
   `,
   styleUrl: './forum-interaction-mesh-3d.component.scss',
   imports: [FaIconComponent, RangeSelectorComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForumInteractionMesh3dComponent {
   private readonly zone = inject(NgZone);
   private readonly destroyRef = inject(DestroyRef);
   private readonly store = inject(Store);

   public readonly graph = input<IVoteRelationGraph>({ edges: [], nodeIds: [], weightById: {} });
   public readonly nameLookup = input<Record<string, { name: string; userName: string }>>({});
   public readonly loading = input(false);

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
   protected readonly ctrlsDisabled = computed(() => !this.hasData() || this.loading());
   protected readonly hovered = signal<IMeshNode | null>(null);
   protected readonly hoverPos = signal<{ x: number; y: number }>({ x: 0, y: 0 });
   protected readonly isFullscreen = signal(false);
   protected readonly fakeFullscreen = signal(false);
   protected readonly autoRotate = signal(this.store.selectSnapshot(VoteState.getAutoRotate));
   protected readonly clusterCliques = signal(this.store.selectSnapshot(VoteState.getClusterCliques));
   protected readonly bridgeLovedHated = signal(this.store.selectSnapshot(VoteState.getBridgeLovedHated));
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
   private pickables: IPickable[] = [];
   private edges: IEdge[] = [];
   private nodePositions = new Map<string, Vector3>();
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
   private meshNodes: IMeshNode[] = [];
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

   constructor() {
      afterNextRender(() => this.init());

      effect(() => {
         this.graph();
         this.nameLookup();
         if (this.ready()) {
            this.rebuild();
         }
      });

      this.destroyRef.onDestroy(() => this.dispose());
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

   private rebuild(preserveCamera = false): void {
      const scene = this.scene;
      const camera = this.camera;
      const controls = this.controls;
      if (!scene || !camera || !controls) {
         return;
      }

      this.disposeGraph();

      const graph = this.graph();
      this.hasData.set(graph.edges.length > 0);
      if (graph.edges.length === 0) {
         this.requestRender();
         return;
      }

      const nodes = this.buildNodes(graph);
      this.meshNodes = nodes;
      const positions = this.layout(graph);
      this.nodePositions = positions;
      this.nodeList.set(nodes.map((n) => ({ id: n.id, name: n.name })));
      const maxTotal = Math.max(1, ...nodes.map((n) => n.total));
      const maxWeight = Math.max(1, ...graph.edges.flatMap((e) => [e.up, e.down, e.reply]));

      const group = new Group();

      // Nodes.
      for (const node of nodes) {
         const pos = positions.get(node.id)!;
         const scale = 1.5 + 2.1 * Math.sqrt(node.total / maxTotal);
         const ring = node.outWeight >= node.inWeight ? this.tintVoter : this.tintAuthor;
         this.addNode(group, node, pos, scale, ring);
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

      // Frame the camera around the laid-out cloud. Skipped on an in-place
      // relayout (e.g. toggling cliques) so the user keeps their current view.
      const bound = new Vector3();
      positions.forEach((p) => bound.max(new Vector3(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))));
      const extent = Math.max(bound.length(), 10);
      const distance = extent * 2.2 + 8;
      camera.far = distance * 8;
      camera.updateProjectionMatrix();
      if (!preserveCamera) {
         controls.target.set(0, 0, 0);
         camera.position.set(extent * 0.3, extent * 0.5, distance);
      }
      controls.update();
      this.requestRender();
   }

   private buildNodes(graph: IVoteRelationGraph): IMeshNode[] {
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
         const entry = this.nameLookup()[id];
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

   /** Lightweight 3D force-directed layout (Fruchterman–Reingold style). */
   private layout(graph: IVoteRelationGraph): Map<string, Vector3> {
      const ids = graph.nodeIds;
      const n = ids.length;
      // When clique mode is on, upvote edges pull harder so users who vote
      // each other up collapse into tight clusters (mutual upvotes pull twice).
      const cluster = this.clusterCliques();
      const maxUp = cluster ? Math.max(1, ...graph.edges.map((e) => e.up)) : 1;
      const pos = new Map<string, Vector3>();
      // Seed on a sphere so the simulation starts spread out and deterministic-ish.
      ids.forEach((id, i) => {
         const phi = Math.acos(1 - (2 * (i + 0.5)) / n);
         const theta = Math.PI * (3 - Math.sqrt(5)) * i;
         pos.set(
            id,
            new Vector3(
               Math.cos(theta) * Math.sin(phi),
               Math.cos(phi),
               Math.sin(theta) * Math.sin(phi),
            ).multiplyScalar(24),
         );
      });

      const k = 14; // ideal edge length
      // Repulsion is O(n²) per step, so scale the step count down as the graph
      // grows to keep large layouts (thousands of profiles) from freezing the
      // tab. Small graphs still get the full, high-quality pass.
      const iterations = Math.max(50, Math.min(320, Math.round(80000 / Math.max(1, n))));
      let temp = k * 1.5;
      const forces = new Map<string, Vector3>(ids.map((id) => [id, new Vector3()]));
      const delta = new Vector3();

      for (let step = 0; step < iterations; step++) {
         forces.forEach((f) => f.set(0, 0, 0));

         // Repulsion between every pair.
         for (let i = 0; i < n; i++) {
            const a = pos.get(ids[i])!;
            const fa = forces.get(ids[i])!;
            for (let j = i + 1; j < n; j++) {
               const b = pos.get(ids[j])!;
               delta.subVectors(a, b);
               let dist = delta.length();
               if (dist < 0.05) {
                  delta.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
                  dist = delta.length() || 0.05;
               }
               const rep = (k * k) / dist;
               delta.multiplyScalar(rep / dist);
               fa.add(delta);
               forces.get(ids[j])!.sub(delta);
            }
         }

         // Attraction along edges.
         for (const edge of graph.edges) {
            const a = pos.get(edge.from);
            const b = pos.get(edge.to);
            if (!a || !b) {
               continue;
            }
            delta.subVectors(a, b);
            const dist = delta.length() || 0.05;
            let att = (dist * dist) / k;
            if (cluster && edge.up > 0) {
               att *= 1 + 3 * Math.sqrt(edge.up / maxUp);
            }
            delta.multiplyScalar(att / dist);
            forces.get(edge.from)!.sub(delta);
            forces.get(edge.to)!.add(delta);
         }

         // Apply with cooling + mild gravity to keep it centred.
         for (const id of ids) {
            const p = pos.get(id)!;
            const f = forces.get(id)!;
            const len = f.length() || 1;
            p.addScaledVector(f, Math.min(len, temp) / len);
            p.addScaledVector(p, -0.012);
         }
         temp = Math.max(k * 0.1, temp * 0.985);
      }

      return pos;
   }

   private addNode(group: Group, node: IMeshNode, position: Vector3, scale: number, ring: string): void {
      const texture = new CanvasTexture(this.initialsCanvas(node.name, ring));
      texture.colorSpace = SRGBColorSpace;
      const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true }));
      sprite.position.copy(position);
      sprite.scale.set(scale, scale, 1);
      group.add(sprite);
      this.pickables.push({ sprite, node });
      if (node.userName) {
         this.loadAvatar(node.userName, ring, texture);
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
      const ratio = weight / maxWeight;
      const shaftRadius = 0.01 + 0.1 * Math.sqrt(ratio);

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

   private initialsCanvas(name: string, ring: string): HTMLCanvasElement {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const cx = size / 2;
      ctx.clearRect(0, 0, size, size);
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 6, 0, Math.PI * 2);
      ctx.fillStyle = ring;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 10, 0, Math.PI * 2);
      ctx.fillStyle = '#1f2429';
      ctx.fill();
      ctx.fillStyle = '#f5f5f5';
      ctx.font = '600 56px manrope, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((name.trim()[0] || '?').toUpperCase(), cx, cx + 2);
      return canvas;
   }

   private loadAvatar(userName: string, ring: string, texture: CanvasTexture): void {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
         const size = 128;
         const canvas = document.createElement('canvas');
         canvas.width = canvas.height = size;
         const ctx = canvas.getContext('2d')!;
         const cx = size / 2;
         ctx.save();
         ctx.beginPath();
         ctx.arc(cx, cx, cx - 6, 0, Math.PI * 2);
         ctx.clip();
         ctx.drawImage(img, 0, 0, size, size);
         ctx.restore();
         ctx.lineWidth = 7;
         ctx.strokeStyle = ring;
         ctx.beginPath();
         ctx.arc(cx, cx, cx - 5, 0, Math.PI * 2);
         ctx.stroke();
         try {
            ctx.getImageData(0, 0, 1, 1);
            texture.image = canvas;
            texture.needsUpdate = true;
            this.requestRender();
         } catch {
            /* tainted — keep the initials tile */
         }
      };
      // Proxied through our own origin (Caddy /avatars) so the texture is
      // CORS-clean and WebGL can use it.
      img.src = `/avatars/${encodeURIComponent(userName)}.jpg`;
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

   private pick(): IMeshNode | null {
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

   // ---- Auto-rotation -----------------------------------------------------

   public toggleAutoRotate(): void {
      const next = !this.autoRotate();
      if (this.controls) {
         this.controls.autoRotate = next;
         this.controls.autoRotateSpeed = 1.5;
      }
      this.autoRotate.set(next);
      this.store.dispatch(new SetVoteAutoRotate(next));
      if (next) this.requestRender();
   }

   // ---- Clique clustering -------------------------------------------------

   /** Relayout so mutual upvoters cluster together, keeping the current view. */
   public toggleClusterCliques(): void {
      this.clusterCliques.update((v) => !v);
      this.store.dispatch(new SetVoteClusterCliques(this.clusterCliques()));
      this.rebuild(true);
   }

   /** Light only the lines connecting net-loved and net-hated users. */
   public toggleBridgeLovedHated(): void {
      this.bridgeLovedHated.update((v) => !v);
      this.store.dispatch(new SetVoteBridgeLovedHated(this.bridgeLovedHated()));
      this.updateHighlights();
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
      let edgeLit: (edge: IEdge) => boolean;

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
      interface IPairAgg {
         a: string;
         b: string;
         up: number;
         down: number;
      }
      // Fold both directions of every pair into one aggregate from the raw
      // graph edges, which carry the real up/down vote counts.
      const pairs = new Map<string, IPairAgg>();
      for (const edge of this.graph().edges) {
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
      const connected: IEdge[] = [];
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
      const score = (n: IMeshNode) =>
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
