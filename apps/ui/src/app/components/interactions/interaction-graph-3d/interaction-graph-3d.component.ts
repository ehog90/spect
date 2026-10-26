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
   signal,
   viewChild,
} from '@angular/core';
import { IUserVoteSummary } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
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

/** How many counterparties to show per side before bucketing the rest into "Egyéb". */
const MAX_COUNTERPARTIES_PER_SIDE = 100;

type NodeSide = 'center' | 'in' | 'out';

interface IGraphNode {
   id: string;
   name: string;
   userName?: string;
   side: NodeSide;
   up: number;
   down: number;
   total: number;
}

interface IPickable {
   sprite: Sprite;
   node: IGraphNode;
}

interface IEdge {
   shaft: Mesh;
   arrow: Mesh;
   fromId: string;
   toId: string;
}

@Component({
   selector: 'regor-interaction-graph-3d',
   template: `
      <div class="g3-wrap" [class.g3-fakescreen]="fakeFullscreen()" #wrap>
         <canvas #canvas class="g3-canvas"></canvas>

         @if (!hasData() && !loading()) {
            <div class="g3-empty">
               <fa-icon [icon]="['fas', 'inbox']" />
               <span>Nincs megjeleníthető szavazat ebben az időszakban.</span>
            </div>
         }
         @if (loading()) {
            <div class="g3-loading" role="status" aria-live="polite">
               <span class="g3-spinner" aria-hidden="true"></span>
               3D nézet töltése...
            </div>
         }

         @if (hovered(); as h) {
            <div class="g3-tooltip" [style.left.px]="hoverPos().x" [style.top.px]="hoverPos().y">
               <strong>{{ h.name }}</strong>
               <span class="g3-tt-side">{{
                  h.side === 'in' ? 'Kapott' : h.side === 'out' ? 'Adott' : ''
               }}</span>
               <span class="g3-tt-row g3-up"><fa-icon icon="arrow-up" /> {{ h.up }}</span>
               <span class="g3-tt-row g3-down"><fa-icon icon="arrow-down" /> {{ h.down }}</span>
            </div>
         }

         @if (hasData()) {
            <div class="g3-legend">
               <span><i class="g3-dot g3-up"></i> Upvote</span>
               <span><i class="g3-dot g3-down"></i> Downvote</span>
               <span><i class="g3-ring g3-in"></i> Kapott (balra)</span>
               <span><i class="g3-ring g3-out"></i> Adott (jobbra)</span>
               <span
                  ><fa-icon icon="arrow-right-long" /> A nyíl a szavazat iránya · vastagság = mennyiség</span
               >
            </div>
         }

         @if (hasData()) {
            <div class="g3-search-wrap">
               <div class="g3-search-row">
                  <fa-icon icon="search" />
                  <input
                     type="search"
                     class="g3-search-text"
                     placeholder="Keresés..."
                     autocomplete="off"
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
         }

         <div class="g3-top-right">
            @if (hasData()) {
               <div class="g3-controls">
                  <button type="button" class="g3-ctrl-btn" (click)="zoomOut()" title="Kicsinyítés">
                     <fa-icon [icon]="['fas', 'magnifying-glass-minus']" />
                  </button>
                  <button type="button" class="g3-ctrl-btn" (click)="zoomIn()" title="Nagyítás">
                     <fa-icon [icon]="['fas', 'magnifying-glass-plus']" />
                  </button>
                  <button
                     type="button"
                     class="g3-ctrl-btn"
                     [class.active]="autoRotate()"
                     (click)="toggleAutoRotate()"
                     title="Automatikus forgás"
                  >
                     <fa-icon [icon]="['fas', 'rotate']" />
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
            }
            <span class="g3-hint">Húzás: forgat · Csíp: zoom</span>
         </div>
      </div>
   `,
   styleUrl: './interaction-graph-3d.component.scss',
   imports: [FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InteractionGraph3dComponent {
   private readonly zone = inject(NgZone);
   private readonly destroyRef = inject(DestroyRef);

   public readonly summary = input<IUserVoteSummary | null>(null);
   public readonly centerLabel = input('');
   public readonly centerUserName = input('');
   public readonly nameLookup = input<Record<string, { name: string; userName: string }>>({});
   public readonly loading = input(false);

   protected readonly hasData = signal(false);
   protected readonly hovered = signal<IGraphNode | null>(null);
   protected readonly hoverPos = signal<{ x: number; y: number }>({ x: 0, y: 0 });
   protected readonly isFullscreen = signal(false);
   protected readonly fakeFullscreen = signal(false);
   protected readonly autoRotate = signal(false);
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
   private graph?: Group;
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

   // Side ring tints (decorative, readable on both themes).
   private readonly tintIn = '#5aa9e6';
   private readonly tintOut = '#f0a35e';

   constructor() {
      afterNextRender(() => this.init());

      effect(() => {
         // Re-read the inputs so the effect tracks them.
         this.summary();
         this.centerLabel();
         this.centerUserName();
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
         const camera = new PerspectiveCamera(45, 1, 0.1, 2000);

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
      this.rebuild();

      document.addEventListener('fullscreenchange', this.onFsChange);
      document.addEventListener('webkitfullscreenchange', this.onFsChange);
   }

   private rebuild(): void {
      const scene = this.scene;
      const camera = this.camera;
      const controls = this.controls;
      if (!scene || !camera || !controls) {
         return;
      }

      this.disposeGraph();

      const summary = this.summary();
      const total =
         (summary?.receivedUpvotes ?? 0) +
         (summary?.receivedDownvotes ?? 0) +
         (summary?.givenUpvotes ?? 0) +
         (summary?.givenDownvotes ?? 0);
      this.hasData.set(!!summary && total > 0);

      if (!summary || total === 0) {
         this.requestRender();
         return;
      }

      const centerNode: IGraphNode = {
         id: summary.userId,
         name: this.centerLabel() || 'Felhasználó',
         userName: this.centerUserName(),
         side: 'center',
         up: 0,
         down: 0,
         total: 0,
      };
      const received = this.sideNodes('in', summary.receivedUpvotesByUser, summary.receivedDownvotesByUser);
      const given = this.sideNodes('out', summary.givenUpvotesByUser, summary.givenDownvotesByUser);

      const maxTotal = Math.max(1, ...received.map((n) => n.total), ...given.map((n) => n.total));
      const maxWeight = Math.max(
         1,
         ...received.flatMap((n) => [n.up, n.down]),
         ...given.flatMap((n) => [n.up, n.down]),
      );
      const radius = Math.min(46, Math.max(18, Math.max(received.length, given.length) * 1.9 + 12));

      const group = new Group();

      // Center node.
      const centerPos = new Vector3(0, 0, 0);
      this.nodePositions.clear();
      this.nodePositions.set(centerNode.id, centerPos.clone());
      this.addNode(group, centerNode, centerPos, 3.2);

      // Counterparty nodes + edges. `toCenter` is the flow direction: received
      // votes flow from the voter into the user; given votes flow out to the author.
      const place = (list: IGraphNode[], sign: 1 | -1, toCenter: boolean) => {
         list.forEach((node, index) => {
            const pos = this.hemispherePoint(index, list.length, sign).multiplyScalar(radius);
            this.nodePositions.set(node.id, pos.clone());
            const scale = 1.6 + 1.9 * Math.sqrt(node.total / maxTotal);
            this.addNode(group, node, pos, scale);

            // Perpendicular offset so up/down edges run parallel and both show.
            const axis = new Vector3().subVectors(centerPos, pos).normalize();
            let perp = new Vector3().crossVectors(axis, new Vector3(0, 1, 0));
            if (perp.lengthSq() < 1e-4) {
               perp = new Vector3(1, 0, 0);
            }
            perp.normalize().multiplyScalar(0.55);

            const from = toCenter ? pos : centerPos;
            const to = toCenter ? centerPos : pos;
            const fromId = toCenter ? node.id : centerNode.id;
            const toId = toCenter ? centerNode.id : node.id;

            if (node.up > 0) {
               const e = this.addEdge(
                  group,
                  from.clone().add(perp),
                  to.clone().add(perp),
                  node.up,
                  maxWeight,
                  this.upColor,
               );
               if (e) this.edges.push({ ...e, fromId, toId });
            }
            if (node.down > 0) {
               const e = this.addEdge(
                  group,
                  from.clone().sub(perp),
                  to.clone().sub(perp),
                  node.down,
                  maxWeight,
                  this.downColor,
               );
               if (e) this.edges.push({ ...e, fromId, toId });
            }
         });
      };
      place(received, -1, true);
      place(given, 1, false);

      this.nodeList.set(
         [centerNode, ...received, ...given]
            .filter((n) => !n.id.endsWith(':__other__'))
            .map((n) => ({ id: n.id, name: n.name })),
      );
      this.updateHighlights();

      scene.add(group);
      this.graph = group;

      // Frame the camera around the whole graph.
      const distance = radius * 2.4 + 6;
      camera.far = distance * 6;
      camera.updateProjectionMatrix();
      controls.target.set(0, 0, 0);
      camera.position.set(radius * 0.2, radius * 0.55, distance);
      controls.update();
      this.requestRender();
   }

   private sideNodes(
      side: 'in' | 'out',
      upMap: Record<string, number>,
      downMap: Record<string, number>,
   ): IGraphNode[] {
      const up = upMap ?? {};
      const down = downMap ?? {};
      const ids = Array.from(new Set([...Object.keys(up), ...Object.keys(down)]));
      const nodeFor = (id: string): IGraphNode => {
         const entry = this.nameLookup()[id];
         const u = up[id] ?? 0;
         const d = down[id] ?? 0;
         return {
            id,
            name: entry?.name || id,
            userName: entry?.userName,
            side,
            up: u,
            down: d,
            total: u + d,
         };
      };
      const all = ids.map(nodeFor).sort((a, b) => b.total - a.total);
      const kept = all.slice(0, MAX_COUNTERPARTIES_PER_SIDE);
      const rest = all.slice(MAX_COUNTERPARTIES_PER_SIDE);
      if (rest.length > 0) {
         const u = rest.reduce((sum, n) => sum + n.up, 0);
         const d = rest.reduce((sum, n) => sum + n.down, 0);
         kept.push({
            id: `${side}:__other__`,
            name: `Egyéb (${rest.length})`,
            side,
            up: u,
            down: d,
            total: u + d,
         });
      }
      return kept;
   }

   /** A point on a hemisphere whose pole points along ±X (sign), spread over Y/Z. */
   private hemispherePoint(index: number, count: number, sign: 1 | -1): Vector3 {
      const golden = Math.PI * (3 - Math.sqrt(5));
      const ax = 0.15 + 0.85 * (1 - (index + 0.5) / Math.max(count, 1));
      const r = Math.sqrt(Math.max(0, 1 - ax * ax));
      const theta = golden * index;
      return new Vector3(ax * sign, Math.cos(theta) * r, Math.sin(theta) * r);
   }

   private addNode(group: Group, node: IGraphNode, position: Vector3, scale: number): void {
      const ring =
         node.side === 'center' ? this.primaryColor : node.side === 'in' ? this.tintIn : this.tintOut;
      const texture = new CanvasTexture(this.initialsCanvas(node.name, ring));
      texture.colorSpace = SRGBColorSpace;
      const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true }));
      sprite.position.copy(position);
      sprite.scale.set(scale, scale, 1);
      group.add(sprite);
      this.pickables.push({ sprite, node });

      // Upgrade to the real avatar if it loads CORS-clean.
      if (node.userName) {
         this.loadAvatar(node.userName, node.name, ring, texture);
      }
   }

   private addEdge(
      group: Group,
      from: Vector3,
      to: Vector3,
      weight: number,
      maxWeight: number,
      color: string,
   ): { shaft: Mesh; arrow: Mesh } | null {
      const dir = new Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) {
         return null;
      }
      const ndir = dir.clone().normalize();
      const up = new Vector3(0, 1, 0);

      const ratio = weight / maxWeight;
      const shaftRadius = 0.04 + 0.34 * Math.sqrt(ratio);

      const gap = 1.4;
      const coneHeight = Math.min(len * 0.4, 1.1 + shaftRadius * 1.6);
      const coneRadius = Math.max(shaftRadius * 2, coneHeight * 0.5);
      const tip = to.clone().addScaledVector(ndir, -gap);
      const base = tip.clone().addScaledVector(ndir, -coneHeight);

      const shaftLen = Math.max(0.05, from.distanceTo(base));
      const shaft = new Mesh(
         new CylinderGeometry(shaftRadius, shaftRadius, shaftLen, 10, 1, true),
         new MeshBasicMaterial({ color, transparent: true, opacity: 0.72 }),
      );
      shaft.position.copy(from.clone().lerp(base, 0.5));
      shaft.quaternion.setFromUnitVectors(up, ndir);
      group.add(shaft);

      const arrow = new Mesh(
         new ConeGeometry(coneRadius, coneHeight, 14),
         new MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }),
      );
      arrow.position.copy(base.clone().lerp(tip, 0.5));
      arrow.quaternion.setFromUnitVectors(up, ndir);
      group.add(arrow);
      return { shaft, arrow };
   }

   /** Fallback circular tile with the name initial — always CORS-clean. */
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

   private loadAvatar(userName: string, name: string, ring: string, texture: CanvasTexture): void {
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
            // Throws if the image tainted the canvas (no CORS) — keep the fallback.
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
      if (this.frame) {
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
      if (node !== this.hovered()) {
         this.zone.run(() => {
            this.hovered.set(node);
            this.hoverPos.set({ x: event.clientX - rect.left + 12, y: event.clientY - rect.top + 12 });
         });
      } else if (node) {
         this.zone.run(() =>
            this.hoverPos.set({ x: event.clientX - rect.left + 12, y: event.clientY - rect.top + 12 }),
         );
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

   private pick(): IGraphNode | null {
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
      if (this.graph && this.scene) {
         this.scene.remove(this.graph);
      }
      this.graph?.traverse((object) => {
         if (object instanceof Mesh) {
            object.geometry.dispose();
            (object.material as MeshBasicMaterial).dispose();
         } else if (object instanceof Sprite) {
            object.material.map?.dispose();
            object.material.dispose();
         }
      });
      this.graph = undefined;
      this.pickables = [];
      this.edges = [];
      cancelAnimationFrame(this.flyFrame);
      this.flyFrame = 0;
      this.nodePositions.clear();
      this.nodeList.set([]);
      this.selectedNodeId = null;
   }

   private dispose(): void {
      cancelAnimationFrame(this.frame);
      cancelAnimationFrame(this.flyFrame);
      const canvas = this.canvas().nativeElement;
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerleave', this.onPointerLeave);
      canvas.removeEventListener('pointerdown', this.onPointerDown);
      canvas.removeEventListener('pointerup', this.onPointerUp);
      document.removeEventListener('fullscreenchange', this.onFsChange);
      document.removeEventListener('webkitfullscreenchange', this.onFsChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => void 0);
      this.disposeGraph();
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
            if (document.exitFullscreen) {
               document.exitFullscreen().catch(() => void 0);
            } else {
               (document as Document & { webkitExitFullscreen?: () => void }).webkitExitFullscreen?.();
            }
         }
      } else {
         const el = this.wrap().nativeElement;
         const req = el.requestFullscreen?.bind(el) ?? (el as any).webkitRequestFullscreen?.bind(el);
         if (req) {
            (req() as Promise<void>).catch(() => {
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
      const active = !!(document.fullscreenElement || (document as any).webkitFullscreenElement);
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
      if (next) this.requestRender();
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
      const pos = this.nodePositions.get(id);
      if (pos) this.flyTo(pos);
   }

   private updateHighlights(): void {
      const sel = this.selectedNodeId;
      const q = this.searchQuery().toLowerCase().trim();
      let matchedIds: Set<string>;
      if (sel) {
         matchedIds = new Set([sel]);
      } else if (q) {
         matchedIds = new Set(
            this.nodeList()
               .filter((n) => n.name.toLowerCase().includes(q) || n.id.toLowerCase().includes(q))
               .map((n) => n.id),
         );
      } else {
         matchedIds = new Set();
      }
      const hasFilter = sel !== null || q.length > 0;
      for (const { sprite, node } of this.pickables) {
         sprite.material.opacity = !hasFilter || matchedIds.has(node.id) ? 1 : 0.12;
      }
      for (const edge of this.edges) {
         const visible = !hasFilter || matchedIds.has(edge.fromId) || matchedIds.has(edge.toId);
         (edge.shaft.material as MeshBasicMaterial).opacity = visible ? 0.72 : 0.05;
         (edge.arrow.material as MeshBasicMaterial).opacity = visible ? 0.95 : 0.05;
      }
      this.requestRender();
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
      const dist = Math.max(6, Math.min(22, offset.length() * 0.6));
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

   // Colours resolved once from the stylesheet so the graph matches the theme.
   private readonly upColor = this.cssVar('--bs-success', '#198754');
   private readonly downColor = this.cssVar('--bs-danger', '#dc3545');
   private readonly primaryColor = this.cssVar('--bs-primary', '#cc4b00');

   private cssVar(name: string, fallback: string): string {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
   }
}
