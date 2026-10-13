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

import { IVoteRelationGraph } from '../vote-relations';

interface IMeshNode {
   id: string;
   name: string;
   userName?: string;
   inWeight: number;
   outWeight: number;
   replyOut: number;
   replyIn: number;
   total: number;
}

interface IPickable {
   sprite: Sprite;
   node: IMeshNode;
}

@Component({
   selector: 'regor-vote-forum-mesh-3d',
   template: `
      <div class="g3-wrap" #wrap>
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
            <span class="g3-hint">Húzás: forgatás · Görgő: nagyítás · Jobb gomb: eltolás</span>
         }
      </div>
   `,
   styleUrl: './vote-forum-mesh-3d.component.scss',
   imports: [FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VoteForumMesh3dComponent {
   private readonly zone = inject(NgZone);
   private readonly destroyRef = inject(DestroyRef);

   public readonly graph = input<IVoteRelationGraph>({ edges: [], nodeIds: [], weightById: {} });
   public readonly nameLookup = input<Record<string, { name: string; userName: string }>>({});
   public readonly loading = input(false);

   protected readonly hasData = signal(false);
   protected readonly hovered = signal<IMeshNode | null>(null);
   protected readonly hoverPos = signal<{ x: number; y: number }>({ x: 0, y: 0 });

   private readonly wrap = viewChild.required<ElementRef<HTMLDivElement>>('wrap');
   private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

   private renderer?: WebGLRenderer;
   private scene?: Scene;
   private camera?: PerspectiveCamera;
   private controls?: OrbitControls;
   private graphGroup?: Group;
   private pickables: IPickable[] = [];
   private readonly raycaster = new Raycaster();
   private readonly pointer = new Vector2();
   private frame = 0;
   private readonly ready = signal(false);

   private readonly tintVoter = '#5aa9e6';
   private readonly tintAuthor = '#f0a35e';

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

      const graph = this.graph();
      this.hasData.set(graph.edges.length > 0);
      if (graph.edges.length === 0) {
         this.requestRender();
         return;
      }

      const nodes = this.buildNodes(graph);
      const positions = this.layout(graph);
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
            this.addEdge(
               group,
               from.clone().add(perp),
               to.clone().add(perp),
               edge.up,
               maxWeight,
               this.upColor,
            );
         }
         if (edge.down > 0) {
            this.addEdge(
               group,
               from.clone().sub(perp),
               to.clone().sub(perp),
               edge.down,
               maxWeight,
               this.downColor,
            );
         }
         if (edge.reply > 0) {
            this.addEdge(
               group,
               from.clone().add(perp2),
               to.clone().add(perp2),
               edge.reply,
               maxWeight,
               this.replyColor,
            );
         }
      }

      scene.add(group);
      this.graphGroup = group;

      // Frame the camera around the laid-out cloud.
      const bound = new Vector3();
      positions.forEach((p) => bound.max(new Vector3(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))));
      const extent = Math.max(bound.length(), 10);
      const distance = extent * 2.2 + 8;
      camera.far = distance * 8;
      camera.updateProjectionMatrix();
      controls.target.set(0, 0, 0);
      camera.position.set(extent * 0.3, extent * 0.5, distance);
      controls.update();
      this.requestRender();
   }

   private buildNodes(graph: IVoteRelationGraph): IMeshNode[] {
      const inW: Record<string, number> = {};
      const outW: Record<string, number> = {};
      const replyOut: Record<string, number> = {};
      const replyIn: Record<string, number> = {};
      for (const edge of graph.edges) {
         outW[edge.from] = (outW[edge.from] ?? 0) + edge.total;
         inW[edge.to] = (inW[edge.to] ?? 0) + edge.total;
         replyOut[edge.from] = (replyOut[edge.from] ?? 0) + edge.reply;
         replyIn[edge.to] = (replyIn[edge.to] ?? 0) + edge.reply;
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
            total: graph.weightById[id] ?? 0,
         };
      });
   }

   /** Lightweight 3D force-directed layout (Fruchterman–Reingold style). */
   private layout(graph: IVoteRelationGraph): Map<string, Vector3> {
      const ids = graph.nodeIds;
      const n = ids.length;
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
      const iterations = 320;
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
            const att = (dist * dist) / k;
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
   ): void {
      const dir = new Vector3().subVectors(to, from);
      const len = dir.length();
      if (len < 1e-4) {
         return;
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

   private readonly upColor = this.cssVar('--bs-success', '#198754');
   private readonly downColor = this.cssVar('--bs-danger', '#dc3545');
   private readonly replyColor = this.cssVar('--bs-info', '#0dcaf0');

   private cssVar(name: string, fallback: string): string {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
   }
}
