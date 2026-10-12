import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   NgZone,
   afterNextRender,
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

@Component({
   selector: 'regor-vote-summary-graph-3d',
   template: `
      <div class="g3-wrap" #wrap>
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
            <span class="g3-hint">Húzás: forgatás · Görgő: nagyítás · Jobb gomb: eltolás</span>
         }
      </div>
   `,
   styleUrl: './vote-summary-graph-3d.component.scss',
   imports: [FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VoteSummaryGraph3dComponent {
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

   private readonly wrap = viewChild.required<ElementRef<HTMLDivElement>>('wrap');
   private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

   private renderer?: WebGLRenderer;
   private scene?: Scene;
   private camera?: PerspectiveCamera;
   private controls?: OrbitControls;
   private graph?: Group;
   private pickables: IPickable[] = [];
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

         const observer = new ResizeObserver(() => this.resize());
         observer.observe(wrap);
         this.destroyRef.onDestroy(() => observer.disconnect());

         this.resize();
      });

      this.ready.set(true);
      this.rebuild();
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
      this.addNode(group, centerNode, centerPos, 3.2);

      // Counterparty nodes + edges. `toCenter` is the flow direction: received
      // votes flow from the voter into the user; given votes flow out to the author.
      const place = (list: IGraphNode[], sign: 1 | -1, toCenter: boolean) => {
         list.forEach((node, index) => {
            const pos = this.hemispherePoint(index, list.length, sign).multiplyScalar(radius);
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

            if (node.up > 0) {
               this.addEdge(
                  group,
                  from.clone().add(perp),
                  to.clone().add(perp),
                  node.up,
                  maxWeight,
                  this.upColor,
               );
            }
            if (node.down > 0) {
               this.addEdge(
                  group,
                  from.clone().sub(perp),
                  to.clone().sub(perp),
                  node.down,
                  maxWeight,
                  this.downColor,
               );
            }
         });
      };
      place(received, -1, true);
      place(given, 1, false);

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

   /**
    * Draws a weighted edge from `from` to `to` with an arrowhead at the `to` end,
    * so both the magnitude (thickness) and the flow direction are visible.
    */
   private addEdge(
      group: Group,
      from: Vector3,
      to: Vector3,
      weight: number,
      maxWeight: number,
      color: string,
   ): void {
      const dir = new Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) {
         return;
      }
      const ndir = dir.clone().normalize();
      const up = new Vector3(0, 1, 0);

      // Thickness scales with the vote count — more votes, clearly thicker.
      const ratio = weight / maxWeight;
      const shaftRadius = 0.04 + 0.34 * Math.sqrt(ratio);

      // Arrowhead sits just short of the target node and points along the flow.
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
            this.renderer.render(this.scene, this.camera);
         }
      });
   }

   private readonly onPointerMove = (event: PointerEvent) => {
      if (event.buttons) {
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
   }

   private dispose(): void {
      cancelAnimationFrame(this.frame);
      const canvas = this.canvas().nativeElement;
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerleave', this.onPointerLeave);
      this.disposeGraph();
      this.controls?.dispose();
      this.renderer?.dispose();
   }

   // Colours resolved once from the stylesheet so the graph matches the theme.
   private readonly upColor = this.cssVar('--bs-success', '#198754');
   private readonly downColor = this.cssVar('--bs-danger', '#dc3545');
   private readonly primaryColor = this.cssVar('--bs-primary', '#cc4b00');

   private cssVar(name: string, fallback: string): string {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
   }
}
