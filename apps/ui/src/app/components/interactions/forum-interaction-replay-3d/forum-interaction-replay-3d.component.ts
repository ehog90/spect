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
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   CanvasTexture,
   Color,
   ConeGeometry,
   CylinderGeometry,
   Group,
   InstancedMesh,
   Matrix4,
   Mesh,
   MeshBasicMaterial,
   PerspectiveCamera,
   Quaternion,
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

import { TimelineEvent, VotesTimeline } from '@app/types/timeline.type';
import { DEFAULT_REPLAY_MINUTES, MIN_REPLAY_MINUTES, MAX_REPLAY_MINUTES } from '../interaction-relations';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { computeLayout } from '../layout-core';
import { edgeCountFactor } from '../edge-style';
import { campsSignal } from '../cluster.client';
import { CAMP_COLORS, timelineInteractionData } from '../interaction-analysis';
import { InteractionInsightsComponent } from '../interaction-insights/interaction-insights.component';
import { InteractionViewSettingsComponent } from '../interaction-view-settings/interaction-view-settings.component';
import { Store } from '@ngxs/store';
import { InteractionViewState } from '@app/store/interaction-view/interaction-view.state';
import { ModalWindowService } from '@services/modal-window.service';

// ---- Internal types -------------------------------------------------------

type ReplayNode = {
   id: string;
   name: string;
   userName?: string;
};

type Pickable = {
   sprite: Sprite;
   node: ReplayNode;
};

/** A precomputed event record used by the animation loop. */
type ReplayEventRecord = {
   /** Event time as a UNIX ms timestamp. */
   timeMs: number;
   type: 'vote' | 'comment' | 'reply';
   /** Voter / replier position (votes and replies with a known recipient). */
   fromPos?: Vector3;
   /** Recipient / author position. */
   toPos: Vector3;
   /** Primary node id (recipient for votes, author for comments/replies). */
   nodeId: string;
   /** Second node involved — voter for votes, recipient for replies. Revealed alongside nodeId. */
   otherNodeId?: string;
   color: string;
   commentId: string | null;
   /** +1 / -1 for vote events, 0 otherwise. */
   voteDir: number;
};

/** A transient animated pulse created when the cursor crosses an event. */
type Pulse = {
   /** Performance.now() timestamp at birth. */
   birthMs: number;
   type: 'dot' | 'ring';
   /** For flowing dot: start position. */
   from?: Vector3;
   /** For flowing dot: end position; for ring: center. */
   to: Vector3;
   sprite: Sprite;
   /** The static edge mesh to brighten then fade (votes). */
   edgeMesh?: Mesh;
};

type EdgeSpec = {
   /** Live node positions (shared with the layout map), so the edge follows distance changes. */
   from: Vector3;
   to: Vector3;
   weight: number;
   maxWeight: number;
};

/** A directed user→user interaction strand carrying pulsating arrows. */
type ArrowPair = {
   /** Absolute event times (ms), ascending — the arrow count follows the cursor. */
   times: number[];
   /** Live node positions plus the sideways strand offset; origin/length derive from them. */
   from: Vector3;
   to: Vector3;
   side: Vector3;
   origin: Vector3;
   axis: Vector3;
   length: number;
   quaternion: Quaternion;
   color: Color;
   phase: number;
   /** Events at or before the cursor. */
   count: number;
};

// ---- Hot-comment tally entry shown in the panel --------------------------

@Component({
   selector: 'regor-forum-interaction-replay-3d',
   template: `
      <div class="g3-wrap" [class.g3-fakescreen]="fakeFullscreen()" #wrap>
         <canvas #canvas class="g3-canvas"></canvas>

         @if (!hasData() && !loading() && !computing()) {
            <div class="g3-empty">
               <fa-icon [icon]="['fas', 'inbox']" />
               <span>Nincs megjeleníthető aktivitás ebben az időszakban.</span>
            </div>
         }
         @if (loading() || computing()) {
            <div class="g3-loading" role="status" aria-live="polite">
               <span class="g3-spinner" aria-hidden="true"></span>
               Élő visszajátszás betöltése...
            </div>
         }

         @if (hovered(); as h) {
            <div class="g3-tooltip" [style.left.px]="hoverPos().x" [style.top.px]="hoverPos().y">
               <strong>{{ h.name }}</strong>
            </div>
         }

         @if (hasData()) {
            <div class="g3-legend">
               <span><i class="g3-dot g3-up"></i> Upvote</span>
               <span><i class="g3-dot g3-down"></i> Downvote</span>
               <span><i class="g3-dot g3-reply"></i> Hozzászólás</span>
               <span><i class="g3-dot g3-rsp"></i> Válasz</span>
            </div>

            <!-- Transport bar -->
            <div class="rp-transport">
               <button
                  type="button"
                  class="rp-play"
                  (click)="togglePlay()"
                  [attr.aria-label]="playing() ? 'Szünet' : 'Lejátszás'"
               >
                  <fa-icon [icon]="['fas', playing() ? 'pause' : 'play']" />
               </button>

               <input
                  type="range"
                  class="rp-slider"
                  [min]="0"
                  [max]="windowMs"
                  [value]="cursorMs()"
                  (input)="onSliderInput($event)"
                  aria-label="Visszajátszás idő"
               />

               <div class="rp-readout">
                  <span class="rp-time">{{ cursorTimeLabel() }}</span>
                  <div class="rp-counts">
                     <span class="rp-c-up"><fa-icon icon="arrow-up" /> {{ upCount() }}</span>
                     <span class="rp-c-down"><fa-icon icon="arrow-down" /> {{ downCount() }}</span>
                     <span class="rp-c-comment"><fa-icon icon="comment" /> {{ commentCount() }}</span>
                     <span class="rp-c-reply"><fa-icon icon="reply" /> {{ replyCount() }}</span>
                  </div>
               </div>

               <div
                  class="g3-ctrl-btn g3-ctrl-speed"
                  (click)="cycleSpeed()"
                  style="cursor:pointer"
                  [title]="'Sebesség: ' + playSpeed() + 'x'"
               >
                  {{ playSpeed() }}×
               </div>

               @if (canRecord) {
                  <button
                     type="button"
                     class="g3-ctrl-btn g3-ctrl-rec"
                     [class.active]="recording()"
                     (click)="toggleRecord()"
                     [title]="recording() ? 'Felvétel leállítása' : 'Videó rögzítése (.webm)'"
                     [attr.aria-label]="recording() ? 'Felvétel leállítása' : 'Videó rögzítése'"
                  >
                     <fa-icon [icon]="['fas', recording() ? 'stop' : 'video']" />
                  </button>
               }
            </div>
         }

         <div class="g3-top-right">
            <div class="g3-controls" [class.g3-controls-idle]="!hasData()" [attr.inert]="hasData() ? null : ''">
               <button type="button" class="g3-ctrl-btn" (click)="zoomOut()" title="Kicsinyítés">
                  <fa-icon [icon]="['fas', 'magnifying-glass-minus']" />
               </button>
               <button type="button" class="g3-ctrl-btn" (click)="zoomIn()" title="Nagyítás">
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
               <button
                  type="button"
                  class="g3-ctrl-btn"
                  [class.active]="campsOn()"
                  [disabled]="!campsOn() && !camps()?.split"
                  (click)="toggleCamps()"
                  [title]="
                     campsOn() ? 'Táborok elrejtése' : camps()?.split ? 'Táborok mutatása' : 'Nincs két tábor'
                  "
                  [attr.aria-pressed]="campsOn()"
               >
                  <fa-icon [icon]="['fas', 'scale-balanced']" />
               </button>
               <button
                  type="button"
                  class="g3-ctrl-btn"
                  (click)="toggleFullscreen()"
                  [title]="isFullscreen() ? 'Kilépés a teljes képernyőből' : 'Teljes képernyő'"
               >
                  <fa-icon [icon]="['fas', isFullscreen() ? 'compress' : 'expand']" />
               </button>
            </div>
            <div class="g3-conn">
               <regor-range-selector
                  [value]="minutes()"
                  (valueChange)="onMinutesChange($event)"
                  [min]="minutesMin"
                  [max]="minutesMax"
                  [step]="minutesStep"
                  [commitOnRelease]="true"
                  ariaLabel="Időablak"
                  [textTemplateStable]="connStable"
                  [textTemplateDirty]="connDirty"
               />
               <ng-template let-value #connStable>
                  <span class="g3-conn-label">{{ formatWindow(value) }} ablak</span>
               </ng-template>
               <ng-template let-value #connDirty>
                  <span class="g3-conn-label g3-conn-dirty">{{ formatWindow(value) }} ablak</span>
               </ng-template>
            </div>
            <span class="g3-hint">Húzás: forgat · Csíp: zoom</span>
         </div>
      </div>

      @if (hasData()) {
         @if (analysis(); as data) {
            @if (camps(); as c) {
               <regor-interaction-insights
                  [data]="data"
                  [camps]="c"
                  timeNote="a kommentek megírásának és a szavazatok beérkezésének ideje szerint"
               />
            }
         }
      }
   `,
   styleUrl: './forum-interaction-replay-3d.component.scss',
   imports: [FaIconComponent, InteractionInsightsComponent, RangeSelectorComponent],
})
export class ForumInteractionReplay3dComponent {
   private readonly zone = inject(NgZone);
   private readonly destroyRef = inject(DestroyRef);
   private readonly store = inject(Store);
   private readonly modalWindowService = inject(ModalWindowService);

   public readonly timeline = input<VotesTimeline | null>(null);
   public readonly nameLookup = input<Record<string, { name: string; userName: string }>>({});
   public readonly loading = input(false);

   public readonly minutes = input<number>(DEFAULT_REPLAY_MINUTES);
   public readonly minutesChange = output<number>();

   protected readonly analysis = computed(() => {
      const tl = this.timeline();
      return tl ? timelineInteractionData(tl.events) : null;
   });
   protected readonly camps = campsSignal(this.analysis);
   protected readonly campsOn = signal(false);
   private campHalos: Sprite[] = [];
   private haloTexture?: CanvasTexture;

   protected readonly minutesMin = MIN_REPLAY_MINUTES;
   protected readonly minutesMax = MAX_REPLAY_MINUTES;
   protected readonly minutesStep = 60;

   // --- Scene state --------------------------------------------------------
   private renderer?: WebGLRenderer;
   private scene?: Scene;
   private camera?: PerspectiveCamera;
   private controls?: OrbitControls;
   private graphGroup?: Group;
   private pulseGroup?: Group;
   private pickables: Pickable[] = [];
   /** Edge meshes keyed by 'voterId_recipientId_up|down'. */
   private edgeMeshes = new Map<string, Mesh>();
   /** Endpoints and weight of each edge mesh, so its shape can be rebuilt when the style changes. */
   private edgeSpecs = new Map<Mesh, EdgeSpec>();
   private arrowMesh?: InstancedMesh;
   private arrowPairs: ArrowPair[] = [];
   private arrowsLive = false;
   private arrowCursorMs = -1;
   private readonly MAX_ARROWS_PER_PAIR = 5;
   private nodePositions = new Map<string, Vector3>();
   /** Distance multiplier the current node positions were stretched by. */
   private appliedDistance = 1;
   private nodeSprites = new Map<string, Sprite>();
   private nodeBaseScale = new Map<string, number>();
   /** Distance to the nearest neighbour per node (from the layout), for sizing. */
   private nodeNeighborDist = new Map<string, number>();
   /** Upper bound on a node's scale so growth never overlaps a neighbour. */
   private nodeMaxScale = new Map<string, number>();
   /** Count of interactions a node has accumulated up to the cursor. */
   private nodeInteractions = new Map<string, number>();
   /** Scale each node is animating toward (grows with interaction count). */
   private nodeTargetScale = new Map<string, number>();
   /** True while any node sprite is still easing toward its target scale. */
   private nodeScalesDirty = false;
   private events: ReplayEventRecord[] = [];
   private activePulses: Pulse[] = [];
   private animFrame = 0;
   /** Guards one-off renders so a single rAF is ever queued at a time. */
   private renderRequested = false;
   private animClock = 0;
   private flyFrame = 0;
   private pointerDownPos = { x: 0, y: 0 };
   private isDragging = false;
   private readonly raycaster = new Raycaster();
   private readonly pointer = new Vector2();
   private dotTexture?: CanvasTexture;
   private ringTexture?: CanvasTexture;

   /** Canvas-capture recorder; writes a .webm of a full playback pass. */
   private mediaRecorder?: MediaRecorder;
   private recordedChunks: Blob[] = [];
   private recordMime = 'video/webm';
   /** Renderer pixel ratio saved while recording at a boosted resolution. */
   private savedPixelRatio?: number;
   /** Long-edge pixel target for recordings (upscaled unless the display is already larger). */
   private readonly RECORD_LONG_EDGE = 1920;

   /** Off-main-thread force-layout worker; computed positions arrive async. */
   private layoutWorker?: Worker;
   /** Incremented per rebuild so stale worker results can be discarded. */
   private buildToken = 0;
   /** Context captured at rebuild, consumed when the worker returns positions. */
   private pendingBuild?: {
      tl: VotesTimeline;
      nodeIds: string[];
      edgeCounts: Map<string, { up: number; down: number }>;
      replyCounts: Map<string, number>;
   };
   /** Avatars to fetch lazily — populated per node, loaded on first reveal. */
   private avatarPending = new Map<string, { userName: string; ring: string }>();

   private readonly wrap = viewChild.required<ElementRef<HTMLDivElement>>('wrap');
   private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

   // --- Replay signals -----------------------------------------------------
   protected readonly hasData = signal(false);
   protected readonly ready = signal(false);
   /** True while the layout worker is computing node positions. */
   protected readonly computing = signal(false);
   protected readonly playing = signal(false);
   /** True while a canvas recording is in progress. */
   protected readonly recording = signal(false);
   protected readonly canRecord = typeof MediaRecorder !== 'undefined';
   protected readonly playSpeed = signal<1 | 2 | 4>(1);
   /**
    * ms offset from tl.from (0 = start of window, windowMs = end).
    * Drives the time-slider and the clock label; updated every rAF frame
    * while playing for smooth motion.
    */
   protected readonly cursorMs = signal(0);
   /**
    * Number of events revealed (≤ cursor). Only updated when events are
    * actually crossed — drives counters and tally so those computed signals
    * don't run 60× per second.
    */
   protected readonly cursorIndex = signal(0);
   protected readonly hovered = signal<ReplayNode | null>(null);
   protected readonly hoverPos = signal<{ x: number; y: number }>({ x: 0, y: 0 });
   protected readonly isFullscreen = signal(false);
   protected readonly fakeFullscreen = signal(false);
   private readonly autoRotate = this.store.selectSignal(InteractionViewState.replay('autoRotate'));
   private readonly arrowsOn = this.store.selectSignal(InteractionViewState.replay('arrowsOn'));
   private readonly badgeDistance = this.store.selectSignal(InteractionViewState.replay('badgeDistance'));
   private readonly edgeThickness = this.store.selectSignal(InteractionViewState.replay('edgeThickness'));
   private readonly countInfluence = this.store.selectSignal(InteractionViewState.replay('countInfluence'));

   /** Duration of the loaded window in ms; used as slider max. */
   protected windowMs = 0;

   // Per-event counters computed from cursorIndex (only re-run when events are crossed)

   protected readonly upCount = computed(() => {
      const max = this.cursorIndex();
      let n = 0;
      for (let i = 0; i < max && i < this.events.length; i++) {
         if (this.events[i].type === 'vote' && this.events[i].voteDir === 1) n++;
      }
      return n;
   });

   protected readonly downCount = computed(() => {
      const max = this.cursorIndex();
      let n = 0;
      for (let i = 0; i < max && i < this.events.length; i++) {
         if (this.events[i].type === 'vote' && this.events[i].voteDir === -1) n++;
      }
      return n;
   });

   protected readonly commentCount = computed(() => {
      const max = this.cursorIndex();
      let n = 0;
      for (let i = 0; i < max && i < this.events.length; i++) {
         if (this.events[i].type === 'comment') n++;
      }
      return n;
   });

   protected readonly replyCount = computed(() => {
      const max = this.cursorIndex();
      let n = 0;
      for (let i = 0; i < max && i < this.events.length; i++) {
         if (this.events[i].type === 'reply') n++;
      }
      return n;
   });

   protected readonly cursorTimeLabel = computed(() => {
      if (!this._fromMs) return '--:--';
      return this.formatTime(this._fromMs + this.cursorMs());
   });

   // Auto-play: maps wall-clock delta to window-time delta at the chosen speed.
   // The whole window (from→to) plays in ~30 s at 1×.
   private playStartWall = 0;
   /** cursorMs value when playback started (ms offset from _fromMs). */
   private _playStartMs = 0;
   /** Private scan pointer — only advances forward; reset to 0 on rebuild or backward scrub. */
   private _cursorIdx = 0;
   /** Absolute ms timestamp of tl.from. */
   private _fromMs = 0;
   private readonly PLAY_DURATION_S = 30;
   /** Revealed node sprite opacity — slightly see-through so overlaps stay legible. */
   private readonly NODE_OPACITY = 0.85;
   /** Settled edge opacity once an interaction has been revealed. */
   private readonly EDGE_OPACITY = 0.72;

   constructor() {
      afterNextRender(() => this.init());

      effect(() => {
         this.timeline();
         this.nameLookup();
         if (this.ready()) {
            untracked(() => this.rebuild());
         }
      });

      effect(() => {
         const on = this.autoRotate();
         untracked(() => {
            if (!this.controls) return;
            this.controls.autoRotate = on;
            this.controls.autoRotateSpeed = 1.5;
            if (on) this.startAnimation();
         });
      });

      effect(() => {
         this.arrowsOn();
         untracked(() => {
            if (!this.ready()) return;
            this.arrowsLive = this.updateArrows(performance.now());
            if (this.arrowsLive) this.startAnimation();
            else this.requestRender();
         });
      });

      effect(() => {
         const distance = this.badgeDistance();
         untracked(() => {
            if (this.ready()) this.applyDistance(distance);
         });
      });

      effect(() => {
         this.edgeThickness();
         this.countInfluence();
         untracked(() => {
            if (!this.ready()) return;
            for (const [mesh, spec] of this.edgeSpecs) this.shapeEdge(mesh, spec);
            this.requestRender();
         });
      });

      effect(() => {
         this.camps();
         this.campsOn();
         untracked(() => {
            if (this.ready()) this.updateCampHalos();
         });
      });

      this.destroyRef.onDestroy(() => this.dispose());
   }

   // ---- Camps --------------------------------------------------------------

   public toggleCamps(): void {
      this.campsOn.update((on) => !on);
   }

   /** A halo in the camp color behind every camp member; it fades in and grows with the node. */
   private updateCampHalos(): void {
      for (const halo of this.campHalos) {
         halo.removeFromParent();
         halo.material.dispose();
      }
      this.campHalos = [];
      const camps = this.camps();
      if (this.campsOn() && camps?.split) {
         this.haloTexture ??= this.buildHaloTexture();
         camps.camps.forEach((members, camp) => {
            for (const id of members) {
               const sprite = this.nodeSprites.get(id);
               if (!sprite) continue;
               const halo = new Sprite(
                  new SpriteMaterial({
                     map: this.haloTexture,
                     color: CAMP_COLORS[camp],
                     transparent: true,
                     depthWrite: false,
                  }),
               );
               halo.scale.set(1.9, 1.9, 1);
               halo.renderOrder = -1;
               halo.raycast = () => {};
               halo.onBeforeRender = () => (halo.material.opacity = sprite.material.opacity * 0.6);
               sprite.add(halo);
               this.campHalos.push(halo);
            }
         });
      }
      this.requestRender();
   }

   private buildHaloTexture(): CanvasTexture {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      gradient.addColorStop(0.35, 'rgba(255, 255, 255, 1)');
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
      return new CanvasTexture(canvas);
   }

   // ---- Helpers ------------------------------------------------------------

   protected authorName(userId: string): string {
      const nl = this.nameLookup();
      return nl[userId]?.name || userId;
   }

   private formatTime(ms: number): string {
      const d = new Date(ms);
      return d.toLocaleString('hu-HU', {
         month: 'short',
         day: 'numeric',
         hour: '2-digit',
         minute: '2-digit',
      });
   }

   // ---- Init ---------------------------------------------------------------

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

      if (this.autoRotate() && this.controls) {
         this.controls.autoRotate = true;
         this.controls.autoRotateSpeed = 1.5;
      }

      document.addEventListener('fullscreenchange', this.onFsChange);
      document.addEventListener('webkitfullscreenchange', this.onFsChange);
   }

   // ---- Graph build --------------------------------------------------------

   private rebuild(): void {
      const scene = this.scene;
      const camera = this.camera;
      const controls = this.controls;
      if (!scene || !camera || !controls) return;

      this.disposeGraph();

      const tl = this.timeline();
      if (!tl || tl.events.length === 0) {
         this.hasData.set(false);
         this.computing.set(false);
         this.zone.run(() => this.playing.set(false));
         this.requestRender();
         return;
      }

      this._fromMs = new Date(tl.from).getTime();
      this.windowMs = new Date(tl.to).getTime() - this._fromMs || 1;

      // --- Build node set and vote edge counts from events -----------------
      const nodeSet = new Set<string>();
      // edge key → { up, down }
      const edgeCounts = new Map<string, { up: number; down: number }>();
      // reply edge key → count
      const replyCounts = new Map<string, number>();

      for (const ev of tl.events) {
         if (ev.type === 'vote') {
            nodeSet.add(ev.voterUserId);
            nodeSet.add(ev.recipientUserId);
            const key = `${ev.voterUserId}\u0000${ev.recipientUserId}`;
            let e = edgeCounts.get(key);
            if (!e) {
               e = { up: 0, down: 0 };
               edgeCounts.set(key, e);
            }
            if (ev.vote === 1) e.up++;
            else e.down++;
         } else if (ev.type === 'reply') {
            nodeSet.add(ev.authorUserId);
            if (ev.recipientUserId) {
               nodeSet.add(ev.recipientUserId);
               const key = `${ev.authorUserId}\u0000${ev.recipientUserId}`;
               replyCounts.set(key, (replyCounts.get(key) ?? 0) + 1);
               // also add a weak layout edge so the nodes pull together
               if (!edgeCounts.has(key)) edgeCounts.set(key, { up: 0, down: 0 });
            }
         } else {
            nodeSet.add(ev.authorUserId);
         }
      }

      const nodeIds = Array.from(nodeSet);

      // Build a flat edge-index array for the layout worker. Attraction uses
      // edge endpoints only (weights are applied later when drawing), so the
      // worker needs nothing but the node count and these index pairs.
      const indexOf = new Map<string, number>();
      nodeIds.forEach((id, i) => indexOf.set(id, i));
      const edgeKeys = Array.from(edgeCounts.keys());
      const edgeIdx = new Int32Array(edgeKeys.length * 2);
      for (let e = 0; e < edgeKeys.length; e++) {
         const sep = edgeKeys[e].indexOf('\u0000');
         edgeIdx[e * 2] = indexOf.get(edgeKeys[e].slice(0, sep))!;
         edgeIdx[e * 2 + 1] = indexOf.get(edgeKeys[e].slice(sep + 1))!;
      }

      this.pendingBuild = { tl, nodeIds, edgeCounts, replyCounts };
      const token = ++this.buildToken;
      this.computing.set(true);
      this.requestRender();
      this.runLayout(token, nodeIds.length, edgeIdx);
   }

   /** Run the force layout off the main thread, falling back to inline compute. */
   private runLayout(token: number, n: number, edges: Int32Array): void {
      if (typeof Worker !== 'undefined') {
         if (!this.layoutWorker) {
            this.layoutWorker = new Worker(new URL('./layout.worker', import.meta.url));
            this.layoutWorker.onmessage = ({
               data,
            }: MessageEvent<{ reqId: number; positions: Float32Array; neighborDist: Float32Array }>) => {
               this.onLayoutResult(data.reqId, data.positions, data.neighborDist);
            };
         }
         this.layoutWorker.postMessage({ reqId: token, n, edges }, [edges.buffer]);
      } else {
         const { positions, neighborDist } = computeLayout(n, edges);
         this.onLayoutResult(token, positions, neighborDist);
      }
   }

   /** Receive computed positions and finish building the scene (ignores stale results). */
   private onLayoutResult(token: number, flat: Float32Array, neighborDist: Float32Array): void {
      if (token !== this.buildToken || !this.pendingBuild) return;
      const { nodeIds } = this.pendingBuild;
      const positions = new Map<string, Vector3>();
      this.nodeNeighborDist.clear();
      for (let i = 0; i < nodeIds.length; i++) {
         positions.set(nodeIds[i], new Vector3(flat[i * 3], flat[i * 3 + 1], flat[i * 3 + 2]));
         this.nodeNeighborDist.set(nodeIds[i], neighborDist[i] || 48);
      }
      this.zone.run(() => this.computing.set(false));
      this.finishBuild(positions);
   }

   /** Build sprites, edges and event records once node positions are known. */
   private finishBuild(positions: Map<string, Vector3>): void {
      const scene = this.scene;
      const camera = this.camera;
      const controls = this.controls;
      const ctx = this.pendingBuild;
      if (!scene || !camera || !controls || !ctx) return;
      const { tl, nodeIds, edgeCounts, replyCounts } = ctx;
      this.pendingBuild = undefined;

      this.hasData.set(true);
      this.nodePositions = positions;
      // The layout is computed at distance 1; stretch it to the current setting.
      this.appliedDistance = this.badgeDistance();
      positions.forEach((p) => p.multiplyScalar(this.appliedDistance));

      const group = new Group();
      const pulseGroup = new Group();
      scene.add(group);
      scene.add(pulseGroup);
      this.graphGroup = group;
      this.pulseGroup = pulseGroup;

      // --- Draw nodes -------------------------------------------------------
      const nl = this.nameLookup();
      const maxEdgeWeight = Math.max(1, ...Array.from(edgeCounts.values()).map((e) => e.up + e.down));

      for (const id of nodeIds) {
         const entry = nl[id];
         const name = entry?.name || id;
         const pos = positions.get(id)!;
         // Size each node to its local spacing so dense clusters don't collide.
         const gap = this.nodeNeighborDist.get(id) ?? 48;
         const scale = Math.min(6, Math.max(1.4, gap * 0.42));
         // Growth (with interactions) may approach but not exceed the neighbour gap.
         this.nodeMaxScale.set(id, Math.max(scale, gap * 0.92));
         const sprite = this.addNodeSprite(group, name, pos, scale, '#4da6ff');
         this.nodeSprites.set(id, sprite);
         this.nodeBaseScale.set(id, scale);
         const node: ReplayNode = { id, name, userName: entry?.userName };
         this.pickables.push({ sprite, node });
         // Defer avatar fetch until the node first appears during playback.
         if (entry?.userName) {
            this.avatarPending.set(id, { userName: entry.userName, ring: '#4da6ff' });
         }
      }

      // --- Draw faint base edge lines for all vote edges -------------------
      for (const [key, counts] of edgeCounts) {
         const [fromId, toId] = key.split('\u0000');
         const fromPos = positions.get(fromId);
         const toPos = positions.get(toId);
         if (!fromPos || !toPos) continue;

         const weight = counts.up + counts.down;
         if (counts.up > 0) {
            const mesh = this.makeEdgeLine(group, fromPos, toPos, this.upColor, weight, maxEdgeWeight);
            if (mesh) this.edgeMeshes.set(`${key}_up`, mesh);
         }
         if (counts.down > 0) {
            const mesh = this.makeEdgeLine(group, fromPos, toPos, this.downColor, weight, maxEdgeWeight);
            if (mesh) this.edgeMeshes.set(`${key}_down`, mesh);
         }
      }

      // --- Draw faint base edge lines for reply edges ----------------------
      const maxReplyWeight = Math.max(1, ...Array.from(replyCounts.values()));
      for (const [key, count] of replyCounts) {
         const [fromId, toId] = key.split('\u0000');
         const fromPos = positions.get(fromId);
         const toPos = positions.get(toId);
         if (!fromPos || !toPos) continue;
         const mesh = this.makeEdgeLine(group, fromPos, toPos, this.replyColor, count, maxReplyWeight);
         if (mesh) this.edgeMeshes.set(`${key}_reply`, mesh);
      }

      // --- Precompute event records -----------------------------------------
      this.events = tl.events.map((ev) => {
         const timeMs = new Date(ev.time).getTime();
         if (ev.type === 'vote') {
            const fromPos = positions.get(ev.voterUserId);
            const toPos = positions.get(ev.recipientUserId);
            const edgeKey = `${ev.voterUserId}\u0000${ev.recipientUserId}_${ev.vote === 1 ? 'up' : 'down'}`;
            return {
               timeMs,
               type: 'vote' as const,
               fromPos,
               toPos: toPos ?? new Vector3(),
               nodeId: ev.recipientUserId,
               otherNodeId: ev.voterUserId,
               color: ev.vote === 1 ? this.upColor : this.downColor,
               commentId: ev.commentId,
               voteDir: ev.vote,
               edgeKey,
            } as ReplayEventRecord & { edgeKey: string };
         } else if (ev.type === 'reply') {
            const fromPos = ev.recipientUserId ? positions.get(ev.authorUserId) : undefined;
            const toPos = ev.recipientUserId
               ? (positions.get(ev.recipientUserId) ?? new Vector3())
               : (positions.get(ev.authorUserId) ?? new Vector3());
            const edgeKey = ev.recipientUserId
               ? `${ev.authorUserId}\u0000${ev.recipientUserId}_reply`
               : undefined;
            return {
               timeMs,
               type: 'reply' as const,
               fromPos,
               toPos,
               nodeId: ev.authorUserId,
               otherNodeId: ev.recipientUserId ?? undefined,
               color: this.replyColor,
               commentId: ev.commentId,
               voteDir: 0,
               edgeKey,
            } as ReplayEventRecord & { edgeKey?: string };
         } else {
            return {
               timeMs,
               type: 'comment' as const,
               toPos: positions.get(ev.authorUserId) ?? new Vector3(),
               nodeId: ev.authorUserId,
               color: this.commentColor,
               commentId: ev.commentId,
               voteDir: 0,
            };
         }
      });

      this.buildArrows(group);
      this.updateCampHalos();

      // Frame camera
      const bound = new Vector3();
      positions.forEach((p) => bound.max(new Vector3(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))));
      const extent = Math.max(bound.length(), 10);
      const distance = extent * 2.2 + 8;
      camera.far = distance * 8;
      camera.updateProjectionMatrix();
      controls.target.set(0, 0, 0);
      camera.position.set(extent * 0.3, extent * 0.5, distance);
      controls.update();

      // Set cursor to start
      this._cursorIdx = 0;
      this.zone.run(() => {
         this.cursorIndex.set(0);
         this.cursorMs.set(0);
      });

      this.requestRender();
   }

   // ---- Pulsating interaction arrows ---------------------------------------

   /** Group events into directed strands and allocate one instanced cone pool for all arrows. */
   private buildArrows(group: Group): void {
      const strands = new Map<string, ArrowPair>();
      const records = this.events as (ReplayEventRecord & { edgeKey?: string })[];
      for (const rec of records) {
         if (!rec.edgeKey || !rec.fromPos) continue;
         let pair = strands.get(rec.edgeKey);
         if (!pair) {
            const axis = new Vector3().subVectors(rec.toPos, rec.fromPos);
            const length = axis.length();
            if (length < 1e-4) continue;
            axis.divideScalar(length);
            // Offset each strand sideways so up/down/reply and the reverse direction stay distinguishable.
            const kind = rec.type === 'reply' ? 2 : rec.voteDir === 1 ? 0 : 1;
            let side = new Vector3().crossVectors(axis, new Vector3(0, 1, 0));
            if (side.lengthSq() < 1e-4) side = new Vector3(1, 0, 0);
            side.normalize().multiplyScalar(0.7 + kind * 0.9);
            pair = {
               times: [],
               from: rec.fromPos,
               to: rec.toPos,
               side,
               origin: rec.fromPos.clone().add(side),
               axis,
               length,
               quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis),
               color: new Color(rec.color),
               phase: Math.random() * Math.PI * 2,
               count: 0,
            };
            strands.set(rec.edgeKey, pair);
         }
         pair.times.push(rec.timeMs);
      }

      this.arrowPairs = Array.from(strands.values());
      if (this.arrowPairs.length === 0) return;

      const mat = new MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false });
      const mesh = new InstancedMesh(
         new ConeGeometry(0.5, 1.4, 8),
         mat,
         this.arrowPairs.length * this.MAX_ARROWS_PER_PAIR,
      );
      mesh.count = 0;
      mesh.frustumCulled = false;
      group.add(mesh);
      this.arrowMesh = mesh;
      this.arrowCursorMs = -1;
   }

   /**
    * Lay out the arrows for the current cursor. More interactions on a strand
    * means more arrows, bigger and faster pulses. Returns true while any arrow is visible.
    */
   private updateArrows(now: number): boolean {
      const mesh = this.arrowMesh;
      if (!mesh) return false;
      if (!this.arrowsOn()) {
         mesh.visible = false;
         return false;
      }
      mesh.visible = true;

      const cursorAbs = this._fromMs + this.cursorMs();
      if (cursorAbs !== this.arrowCursorMs) {
         this.arrowCursorMs = cursorAbs;
         for (const pair of this.arrowPairs) {
            // Upper bound: number of events at or before the cursor.
            let lo = 0;
            let hi = pair.times.length;
            while (lo < hi) {
               const mid = (lo + hi) >> 1;
               if (pair.times[mid] <= cursorAbs) lo = mid + 1;
               else hi = mid;
            }
            pair.count = lo;
         }
      }

      const t = now / 1000;
      const matrix = new Matrix4();
      const position = new Vector3();
      const scale = new Vector3();
      let slot = 0;
      for (const pair of this.arrowPairs) {
         if (pair.count === 0) continue;
         const n = Math.min(this.MAX_ARROWS_PER_PAIR, 1 + Math.floor(Math.log2(pair.count)));
         const size = 1 + 0.2 * (n - 1);
         const flow = 0.22 + 0.05 * n;
         for (let i = 0; i < n; i++) {
            const progress = (t * flow + i / n + pair.phase) % 1;
            const pulse = 0.78 + 0.22 * Math.sin(t * (3 + n) + pair.phase + i * 1.7);
            const fade = Math.sin(Math.PI * progress);
            const s = size * pulse * (0.35 + 0.65 * fade);
            position.copy(pair.origin).addScaledVector(pair.axis, pair.length * (0.1 + 0.8 * progress));
            scale.set(s, s, s);
            matrix.compose(position, pair.quaternion, scale);
            mesh.setMatrixAt(slot, matrix);
            mesh.setColorAt(slot, pair.color);
            slot++;
         }
      }
      mesh.count = slot;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      return slot > 0;
   }

   public openSettings(): void {
      // Native fullscreen only shows the wrapper element, which would hide the body-level modal.
      if (this.isFullscreen() && !this.fakeFullscreen() && document.exitFullscreen) {
         document.exitFullscreen().catch(() => void 0);
      }
      this.modalWindowService.showModalWindow<InteractionViewSettingsComponent>(
         InteractionViewSettingsComponent,
         { variant: 'replay' },
         'md',
         'Megjelenítés beállításai',
      );
   }

   private addNodeSprite(group: Group, name: string, position: Vector3, scale: number, ring: string): Sprite {
      const texture = new CanvasTexture(this.initialsCanvas(name, ring));
      texture.colorSpace = SRGBColorSpace;
      const mat = new SpriteMaterial({ map: texture, transparent: true, opacity: 0 });
      const sprite = new Sprite(mat);
      sprite.position.copy(position);
      sprite.scale.set(scale, scale, 1);
      group.add(sprite);
      return sprite;
   }

   private makeEdgeLine(
      group: Group,
      from: Vector3,
      to: Vector3,
      color: string,
      weight: number,
      maxWeight: number,
   ): Mesh | null {
      if (from.distanceTo(to) < 1e-4) return null;
      const mesh = new Mesh(
         new CylinderGeometry(1, 1, 1, 6, 1, true),
         new MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0,
            depthWrite: false,
         }),
      );
      mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
      const spec: EdgeSpec = { from, to, weight, maxWeight };
      this.edgeSpecs.set(mesh, spec);
      this.shapeEdge(mesh, spec);
      group.add(mesh);
      return mesh;
   }

   /** Fits an edge cylinder between its two (live) node positions using the thickness settings. */
   private shapeEdge(mesh: Mesh, spec: EdgeSpec): void {
      const radius =
         (0.24 + 0.4 * edgeCountFactor(spec.weight, spec.maxWeight, this.countInfluence())) *
         this.edgeThickness();
      mesh.geometry.dispose();
      mesh.geometry = new CylinderGeometry(radius, radius, spec.from.distanceTo(spec.to), 6, 1, true);
      mesh.position.copy(spec.from).lerp(spec.to, 0.5);
   }

   /**
    * Stretches the whole layout by `distance` relative to the last applied value, moving the
    * nodes, lines and arrow strands in place so playback keeps running.
    */
   private applyDistance(distance: number): void {
      if (distance === this.appliedDistance) return;
      const factor = distance / this.appliedDistance;
      this.appliedDistance = distance;
      for (const [id, pos] of this.nodePositions) {
         pos.multiplyScalar(factor);
         this.nodeSprites.get(id)?.position.copy(pos);
      }
      for (const [mesh, spec] of this.edgeSpecs) this.shapeEdge(mesh, spec);
      for (const pair of this.arrowPairs) {
         pair.length = pair.from.distanceTo(pair.to);
         pair.origin.copy(pair.from).add(pair.side);
      }
      if (this.arrowMesh && this.arrowsOn()) this.startAnimation();
      else this.requestRender();
   }

   // ---- Replay: cursor + play/pause ----------------------------------------

   public togglePlay(): void {
      if (this.playing()) {
         this.zone.run(() => this.playing.set(false));
         this.stopAnimation();
      } else {
         // If at end, restart from beginning
         if (this.cursorMs() >= this.windowMs || this.cursorIndex() >= this.events.length) {
            this._cursorIdx = 0;
            this.zone.run(() => {
               this.cursorIndex.set(0);
               this.cursorMs.set(0);
            });
            this.clearPulses();
            this.resetEdgeOpacities();
         }
         this._cursorIdx = this.cursorIndex();
         this._playStartMs = this.cursorMs();
         this.playStartWall = performance.now();
         this.zone.run(() => this.playing.set(true));
         this.startAnimation();
      }
   }

   public cycleSpeed(): void {
      const next = this.playSpeed() === 1 ? 2 : this.playSpeed() === 2 ? 4 : 1;
      this.zone.run(() => this.playSpeed.set(next as 1 | 2 | 4));
      // Rebase the play clock so speed change takes effect from current position
      this._playStartMs = this.cursorMs();
      this._cursorIdx = this.cursorIndex();
      this.playStartWall = performance.now();
   }

   /** Start/stop recording the canvas to a downloadable .webm. */
   public toggleRecord(): void {
      if (this.recording()) {
         this.stopRecording();
         return;
      }
      const canvas = this.canvas().nativeElement;
      if (!this.canRecord || !canvas.captureStream) return;

      this.recordMime =
         ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) =>
            MediaRecorder.isTypeSupported(m),
         ) ?? 'video/webm';

      // Boost the render resolution before opening the stream so the capture
      // is hi-res regardless of the display size.
      this.applyRecordResolution();

      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
         mimeType: this.recordMime,
         videoBitsPerSecond: 16_000_000,
      });
      this.recordedChunks = [];
      recorder.ondataavailable = (e) => {
         if (e.data.size) this.recordedChunks.push(e.data);
      };
      recorder.onstop = () => {
         this.restoreResolution();
         this.downloadRecording();
      };
      this.mediaRecorder = recorder;
      this.zone.run(() => this.recording.set(true));
      recorder.start();

      // Play the whole window from the start so the full pass is captured.
      this.restartPlayback();
   }

   /** Reset the cursor to 0 and begin playback (used when recording starts). */
   private restartPlayback(): void {
      this._cursorIdx = 0;
      this.clearPulses();
      this.resetEdgeOpacities();
      this.resetNodeScales();
      this._playStartMs = 0;
      this.playStartWall = performance.now();
      this.zone.run(() => {
         this.cursorIndex.set(0);
         this.cursorMs.set(0);
         this.playing.set(true);
      });
      this.startAnimation();
   }

   private stopRecording(): void {
      this.zone.run(() => {
         this.recording.set(false);
         this.playing.set(false);
      });
      const recorder = this.mediaRecorder;
      this.mediaRecorder = undefined;
      if (recorder && recorder.state !== 'inactive') {
         recorder.stop(); // fires onstop → downloadRecording
      }
   }

   private downloadRecording(): void {
      if (!this.recordedChunks.length) return;
      const blob = new Blob(this.recordedChunks, { type: this.recordMime });
      this.recordedChunks = [];
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const a = document.createElement('a');
      a.href = url;
      a.download = `visszajatszas-${stamp}.webm`;
      a.click();
      URL.revokeObjectURL(url);
   }

   /** Raise the backing-store resolution for a crisp recording (never downgrades). */
   private applyRecordResolution(): void {
      if (!this.renderer || !this.camera) return;
      const { clientWidth, clientHeight } = this.wrap().nativeElement;
      if (!clientWidth || !clientHeight) return;
      const needed = this.RECORD_LONG_EDGE / Math.max(clientWidth, clientHeight);
      this.savedPixelRatio = this.renderer.getPixelRatio();
      this.renderer.setPixelRatio(Math.max(this.savedPixelRatio, needed));
      this.renderer.setSize(clientWidth, clientHeight, false);
      this.camera.aspect = clientWidth / clientHeight;
      this.camera.updateProjectionMatrix();
      this.requestRender();
   }

   /** Restore the display pixel ratio after a recording ends. */
   private restoreResolution(): void {
      if (!this.renderer || this.savedPixelRatio == null) return;
      this.renderer.setPixelRatio(this.savedPixelRatio);
      this.savedPixelRatio = undefined;
      this.resize();
   }

   public onSliderInput(event: Event): void {
      const newMs = parseInt((event.target as HTMLInputElement).value, 10);
      this.zone.run(() => {
         this.playing.set(false);
      });
      this.seekTo(newMs);
      // Keep the render loop running for autorotate; seekTo already issued a
      // one-off render for the paused case.
      if (this.autoRotate()) this.startAnimation();
   }

   private seekTo(newMs: number): void {
      const oldMs = this.cursorMs();
      if (newMs < oldMs) {
         // Scrub backward: clear pulses, reset edge opacities, re-scan from start
         this.clearPulses();
         this.resetEdgeOpacities();
         this.resetNodeScales();
         this._cursorIdx = 0;
      }
      // Find the event count corresponding to this time offset
      const targetAbsMs = this._fromMs + newMs;
      const prevIdx = this._cursorIdx;
      let newIdx = this._cursorIdx;
      while (newIdx < this.events.length && this.events[newIdx].timeMs <= targetAbsMs) newIdx++;
      // Instantly reveal edges and nodes for events crossed during a forward scrub (no animation)
      if (newIdx > prevIdx) {
         for (let i = prevIdx; i < newIdx; i++) {
            const evRec = this.events[i] as ReplayEventRecord & { edgeKey?: string };
            if (evRec.edgeKey) {
               const mesh = this.edgeMeshes.get(evRec.edgeKey);
               if (mesh) (mesh.material as MeshBasicMaterial).opacity = this.EDGE_OPACITY;
            }
            this.revealNode(evRec.nodeId, false);
            if (evRec.otherNodeId) this.revealNode(evRec.otherNodeId, false);
         }
      }
      this._cursorIdx = newIdx;
      this.zone.run(() => {
         this.cursorIndex.set(newIdx);
         this.cursorMs.set(newMs);
      });
      // Arrow counts follow the cursor, so refresh them through the render loop.
      if (this.arrowMesh && this.arrowsOn()) this.startAnimation();
      else this.requestRender();
   }

   // ---- Animation loop -----------------------------------------------------

   private startAnimation(): void {
      if (this.animFrame) return;
      this.animClock = performance.now();
      const loop = () => {
         const now = performance.now();
         if (this.playing()) {
            this.tickPlayback(now);
         }
         this.tickPulses(now);
         this.tickNodeScales();
         this.arrowsLive = this.updateArrows(now);
         if (this.autoRotate()) this.controls?.update();
         if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
         }
         const busy = this.activePulses.length > 0 || this.playing() || this.nodeScalesDirty;
         // Playback finished and the scene has settled — finalize any recording,
         // even if autorotate or arrows keep the loop running.
         if (!busy && this.recording()) this.stopRecording();
         if (busy || this.autoRotate() || this.arrowsLive) {
            this.animFrame = requestAnimationFrame(loop);
         } else {
            this.animFrame = 0;
         }
      };
      this.animFrame = requestAnimationFrame(loop);
   }

   private stopAnimation(): void {
      if (this.animFrame) {
         cancelAnimationFrame(this.animFrame);
         this.animFrame = 0;
      }
   }

   /** Advance cursor based on elapsed wall time. */
   private tickPlayback(now: number): void {
      const wallMs = now - this.playStartWall;
      const speed = this.playSpeed();

      // How much window-ms has elapsed since play was started
      const windowMsPerWallMs = (this.windowMs / (this.PLAY_DURATION_S * 1000)) * speed;
      const newCursorMs = Math.min(this._playStartMs + wallMs * windowMsPerWallMs, this.windowMs);

      // Update slider every frame for smooth motion
      this.zone.run(() => this.cursorMs.set(newCursorMs));

      // Advance scan pointer — only forward, never re-scan from the beginning
      const targetAbsMs = this._fromMs + newCursorMs;
      let idx = this._cursorIdx;
      while (idx < this.events.length && this.events[idx].timeMs <= targetAbsMs) {
         this.emitPulse(idx);
         idx++;
      }
      if (idx !== this._cursorIdx) {
         this._cursorIdx = idx;
         this.zone.run(() => this.cursorIndex.set(idx));
      }

      if (newCursorMs >= this.windowMs) {
         this.zone.run(() => this.playing.set(false));
      }
   }

   /** Animate all active pulses; remove expired ones. */
   private tickPulses(now: number): void {
      const PULSE_LIFE_MS = 2000;
      const remaining: Pulse[] = [];
      for (const pulse of this.activePulses) {
         const age = now - pulse.birthMs;
         const frac = Math.min(age / PULSE_LIFE_MS, 1);

         if (pulse.type === 'dot' && pulse.from) {
            // Flow along edge
            const t = frac;
            pulse.sprite.position.lerpVectors(pulse.from, pulse.to, t);
            pulse.sprite.material.opacity = 0.2 + 0.8 * Math.sin(t * Math.PI);
            pulse.sprite.scale.setScalar(4.0 + 4.0 * Math.sin(t * Math.PI));
         } else if (pulse.type === 'ring') {
            // Expand and fade
            const ringScale = 1 + 3 * frac;
            pulse.sprite.scale.setScalar(ringScale * 2.8);
            pulse.sprite.material.opacity = (1 - frac) * 0.85;
         }

         // Bright flash → smooth fade to settled opacity
         if (pulse.edgeMesh) {
            const mat = pulse.edgeMesh.material as MeshBasicMaterial;
            mat.opacity = this.EDGE_OPACITY + (1 - this.EDGE_OPACITY) * Math.max(0, 1 - frac * 1.5);
         }

         if (age < PULSE_LIFE_MS) {
            remaining.push(pulse);
         } else {
            this.pulseGroup?.remove(pulse.sprite);
            pulse.sprite.material.dispose();
            if (pulse.edgeMesh) {
               // Settle edge to faint revealed state
               (pulse.edgeMesh.material as MeshBasicMaterial).opacity = this.EDGE_OPACITY;
            }
         }
      }
      this.activePulses = remaining;
   }

   /** Emit a visual pulse for the event at `idx`. */
   private emitPulse(idx: number): void {
      if (!this.pulseGroup) return;
      const ev = this.events[idx] as ReplayEventRecord & { edgeKey?: string };
      const now = performance.now();

      if ((ev.type === 'vote' || ev.type === 'reply') && ev.fromPos) {
         // Flowing dot along the edge
         const dot = this.makeDotSprite(ev.color);
         dot.position.copy(ev.fromPos);
         this.pulseGroup.add(dot);

         const edgeMesh = ev.edgeKey ? this.edgeMeshes.get(ev.edgeKey) : undefined;

         this.activePulses.push({
            birthMs: now,
            type: 'dot',
            from: ev.fromPos.clone(),
            to: ev.toPos.clone(),
            sprite: dot,
            edgeMesh,
         });

         // Briefly brighten the edge
         if (edgeMesh) {
            (edgeMesh.material as MeshBasicMaterial).opacity = 1;
         }
      } else if (ev.type === 'comment' || (ev.type === 'reply' && !ev.fromPos)) {
         // Expanding ring at author node
         const ring = this.makeRingSprite(this.commentColor);
         ring.position.copy(ev.toPos);
         ring.scale.setScalar(2.8);
         this.pulseGroup.add(ring);

         this.activePulses.push({
            birthMs: now,
            type: 'ring',
            to: ev.toPos.clone(),
            sprite: ring,
         });
      }

      // Reveal nodes involved in this event
      this.revealNode(ev.nodeId);
      if (ev.otherNodeId) this.revealNode(ev.otherNodeId);

      // Node glow burst
      this.nodeGlowBurst(ev.nodeId, now);
   }

   private revealNode(nodeId: string, animate = true): void {
      const sprite = this.nodeSprites.get(nodeId);
      if (!sprite) return;
      if (sprite.material.opacity === 0) sprite.material.opacity = this.NODE_OPACITY;
      // Fetch the avatar the first time this node becomes visible.
      const pending = this.avatarPending.get(nodeId);
      if (pending) {
         this.avatarPending.delete(nodeId);
         this.loadAvatar(pending.userName, pending.ring, sprite.material.map as CanvasTexture);
      }
      // Grow the node as it accumulates interactions (position/distance unchanged),
      // capped at its neighbour gap so growth can't cause overlaps.
      const count = (this.nodeInteractions.get(nodeId) ?? 0) + 1;
      this.nodeInteractions.set(nodeId, count);
      const base = this.nodeBaseScale.get(nodeId) ?? 3.5;
      const cap = this.nodeMaxScale.get(nodeId) ?? base * 2.5;
      const target = Math.min(cap, base * (1 + Math.min(7, Math.sqrt(count) * 0.9)));
      this.nodeTargetScale.set(nodeId, target);
      if (animate) {
         this.nodeScalesDirty = true;
      } else {
         sprite.scale.set(target, target, 1);
      }
   }

   /** Ease every node sprite toward its interaction-driven target scale. */
   private tickNodeScales(): void {
      if (!this.nodeScalesDirty) return;
      let moving = false;
      for (const [id, target] of this.nodeTargetScale) {
         const sprite = this.nodeSprites.get(id);
         if (!sprite) continue;
         const cur = sprite.scale.x;
         const diff = target - cur;
         if (Math.abs(diff) > 0.01) {
            const next = cur + diff * 0.14;
            sprite.scale.set(next, next, 1);
            moving = true;
         } else if (cur !== target) {
            sprite.scale.set(target, target, 1);
         }
      }
      this.nodeScalesDirty = moving;
   }

   /** Snap all nodes back to base scale (used on backward scrub / rebuild). */
   private resetNodeScales(): void {
      this.nodeInteractions.clear();
      this.nodeTargetScale.clear();
      for (const [id, sprite] of this.nodeSprites) {
         const base = this.nodeBaseScale.get(id) ?? 3.5;
         sprite.scale.set(base, base, 1);
      }
      this.nodeScalesDirty = false;
   }

   private nodeGlowBurst(nodeId: string, now: number): void {
      const sprite = this.nodeSprites.get(nodeId);
      if (!sprite) return;
      // Match the burst to the node's current (grown) size.
      const current = sprite.scale.x || this.nodeBaseScale.get(nodeId) || 3.5;
      const ring = this.makeRingSprite('#4da6ff');
      ring.position.copy(sprite.position);
      ring.scale.setScalar(current * 1.2);
      this.pulseGroup?.add(ring);
      this.activePulses.push({
         birthMs: now - 300, // short-lived
         type: 'ring',
         to: sprite.position.clone(),
         sprite: ring,
      });
   }

   private clearPulses(): void {
      for (const pulse of this.activePulses) {
         this.pulseGroup?.remove(pulse.sprite);
         pulse.sprite.material.dispose();
      }
      this.activePulses = [];
   }

   private resetEdgeOpacities(): void {
      for (const mesh of this.edgeMeshes.values()) {
         (mesh.material as MeshBasicMaterial).opacity = 0;
      }
      for (const sprite of this.nodeSprites.values()) {
         sprite.material.opacity = 0;
      }
   }

   // ---- Rendering ----------------------------------------------------------

   private requestRender(): void {
      // The continuous animation loop (startAnimation) owns rendering while it
      // runs; otherwise schedule exactly one frame. Autorotate keeps the loop
      // alive, so requestRender never needs to re-arm itself here.
      if (this.animFrame || this.renderRequested) return;
      this.renderRequested = true;
      requestAnimationFrame(() => {
         this.renderRequested = false;
         if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
         }
      });
   }

   // ---- Pointer events / picking -------------------------------------------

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

   private readonly onPointerUp = (_event: PointerEvent) => {
      // click-to-focus could be added here
   };

   private pick(): ReplayNode | null {
      if (!this.camera || this.pickables.length === 0) return null;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(this.pickables.map((p) => p.sprite))[0];
      if (!hit) return null;
      return this.pickables.find((p) => p.sprite === hit.object)?.node ?? null;
   }

   // ---- Resize + fullscreen ------------------------------------------------

   private resize(): void {
      if (!this.renderer || !this.camera) return;
      const { clientWidth, clientHeight } = this.wrap().nativeElement;
      if (!clientWidth || !clientHeight) return;
      this.renderer.setSize(clientWidth, clientHeight, false);
      this.camera.aspect = clientWidth / clientHeight;
      this.camera.updateProjectionMatrix();
      this.requestRender();
   }

   public toggleFullscreen(): void {
      if (this.isFullscreen()) {
         if (this.fakeFullscreen()) {
            this.fakeFullscreen.set(false);
            this.isFullscreen.set(false);
            setTimeout(() => this.resize());
         } else {
            const docEx = document as Document & { webkitExitFullscreen?: () => void };
            if (document.exitFullscreen) document.exitFullscreen().catch(() => void 0);
            else docEx.webkitExitFullscreen?.();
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

   // ---- Zoom --------------------------------------------------------------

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

   // ---- Minutes window control ---------------------------------------------

   public onMinutesChange(value: number): void {
      this.minutesChange.emit(value);
   }

   /** Formats a window length in minutes as e.g. "45 perc", "3 óra", "1 nap 6 óra". */
   protected formatWindow(totalMinutes: number): string {
      const total = Math.max(0, Math.round(totalMinutes));
      const days = Math.floor(total / 1440);
      const hours = Math.floor((total % 1440) / 60);
      const minutes = total % 60;
      const parts: string[] = [];
      if (days > 0) parts.push(`${days} nap`);
      if (hours > 0) parts.push(`${hours} óra`);
      if (minutes > 0 || parts.length === 0) parts.push(`${minutes} perc`);
      return parts.join(' ');
   }

   // ---- Dispose ------------------------------------------------------------

   private disposeGraph(): void {
      this.stopAnimation();
      this.clearPulses();
      if (this.graphGroup && this.scene) {
         this.scene.remove(this.graphGroup);
      }
      if (this.pulseGroup && this.scene) {
         this.scene.remove(this.pulseGroup);
      }
      this.graphGroup?.traverse((obj) => {
         if (obj instanceof InstancedMesh) {
            obj.dispose();
         }
         if (obj instanceof Mesh) {
            obj.geometry.dispose();
            (obj.material as MeshBasicMaterial).dispose();
         } else if (obj instanceof Sprite) {
            obj.material.map?.dispose();
            obj.material.dispose();
         }
      });
      this.graphGroup = undefined;
      this.pulseGroup = undefined;
      this.pickables = [];
      this.edgeMeshes.clear();
      this.edgeSpecs.clear();
      this.arrowMesh = undefined;
      this.arrowPairs = [];
      this.arrowsLive = false;
      this.arrowCursorMs = -1;
      this.nodePositions.clear();
      this.nodeSprites.clear();
      this.nodeBaseScale.clear();
      this.nodeNeighborDist.clear();
      this.nodeMaxScale.clear();
      this.nodeInteractions.clear();
      this.nodeTargetScale.clear();
      this.nodeScalesDirty = false;
      this.avatarPending.clear();
      this.campHalos = [];
      this.events = [];
      cancelAnimationFrame(this.flyFrame);
      this.flyFrame = 0;
   }

   private dispose(): void {
      this.stopAnimation();
      cancelAnimationFrame(this.flyFrame);
      const canvas = this.canvas().nativeElement;
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerleave', this.onPointerLeave);
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      document.removeEventListener('fullscreenchange', this.onFsChange);
      document.removeEventListener('webkitfullscreenchange', this.onFsChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => void 0);
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
         this.mediaRecorder.stop();
      }
      this.mediaRecorder = undefined;
      this.disposeGraph();
      this.layoutWorker?.terminate();
      this.layoutWorker = undefined;
      this.dotTexture?.dispose();
      this.ringTexture?.dispose();
      this.haloTexture?.dispose();
      this.controls?.dispose();
      this.renderer?.dispose();
   }

   // ---- Canvas helpers (lifted from mesh component) ------------------------

   private initialsCanvas(name: string, ring: string): HTMLCanvasElement {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const cx = size / 2;
      ctx.clearRect(0, 0, size, size);

      // Vivid gradient disc so the placeholder is clearly visible against the
      // dark scene (the old flat near-black fill was hard to make out).
      const grad = ctx.createLinearGradient(0, 10, 0, size - 10);
      grad.addColorStop(0, '#5db4ff');
      grad.addColorStop(1, '#275f93');
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 8, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Bright ring for separation from neighbours.
      ctx.lineWidth = 7;
      ctx.strokeStyle = ring;
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 7, 0, Math.PI * 2);
      ctx.stroke();

      // Bold, high-contrast initial with a soft shadow for legibility.
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 72px manrope, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 6;
      ctx.fillText((name.trim()[0] || '?').toUpperCase(), cx, cx + 4);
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
            /* tainted */
         }
      };
      img.src = `/avatars/${encodeURIComponent(userName)}.jpg`;
   }

   private makeDotSprite(color: string): Sprite {
      if (!this.dotTexture) this.dotTexture = this.buildDotTexture();
      const mat = new SpriteMaterial({
         map: this.dotTexture,
         color,
         transparent: true,
         depthWrite: false,
      });
      const dot = new Sprite(mat);
      dot.scale.setScalar(5.0);
      return dot;
   }

   private makeRingSprite(color: string): Sprite {
      if (!this.ringTexture) this.ringTexture = this.buildRingTexture();
      const mat = new SpriteMaterial({
         map: this.ringTexture,
         color,
         transparent: true,
         depthWrite: false,
      });
      return new Sprite(mat);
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

   private buildRingTexture(): CanvasTexture {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const cx = size / 2;
      ctx.strokeStyle = '#4da6ff';
      ctx.lineWidth = 9;
      ctx.shadowColor = '#4da6ff';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(cx, cx, cx - 12, 0, Math.PI * 2);
      ctx.stroke();
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      return texture;
   }

   // ---- Arrow edges (cones) for visible relations --------------------------

   private makeArrowEdge(group: Group, from: Vector3, to: Vector3, color: string): void {
      const dir = new Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) return;
      const ndir = dir.clone().normalize();
      const up = new Vector3(0, 1, 0);

      const gap = 1.0;
      const coneHeight = Math.min(len * 0.35, 0.55);
      const coneRadius = Math.max(0.12, coneHeight * 0.44);
      const tip = to.clone().addScaledVector(ndir, -gap);
      const base = tip.clone().addScaledVector(ndir, -coneHeight);

      const shaftLen = Math.max(0.05, from.distanceTo(base));
      const shaft = new Mesh(
         new CylinderGeometry(0.04, 0.04, shaftLen, 6, 1, true),
         new MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }),
      );
      shaft.position.copy(from.clone().lerp(base, 0.5));
      shaft.quaternion.setFromUnitVectors(up, ndir);
      group.add(shaft);

      const arrow = new Mesh(
         new ConeGeometry(coneRadius, coneHeight, 10),
         new MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false }),
      );
      arrow.position.copy(base.clone().lerp(tip, 0.5));
      arrow.quaternion.setFromUnitVectors(up, ndir);
      group.add(arrow);
   }

   // ---- Colors -------------------------------------------------------------

   private readonly upColor = this.cssVar('--bs-success', '#198754');
   private readonly downColor = this.cssVar('--bs-danger', '#dc3545');
   private readonly commentColor = this.cssVar('--bs-info', '#0dcaf0');
   private readonly replyColor = this.cssVar('--bs-warning', '#ffc107');

   private cssVar(name: string, fallback: string): string {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
   }
}
