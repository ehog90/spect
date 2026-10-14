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
   output,
   signal,
   viewChild,
} from '@angular/core';
import {
   AmbientLight,
   BoxGeometry,
   Color,
   DirectionalLight,
   GridHelper,
   InstancedMesh,
   Material,
   MeshStandardMaterial,
   Object3D,
   PerspectiveCamera,
   Raycaster,
   Scene,
   Vector2,
   WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';

export interface IHeatmap3dCell {
   count: number;
   color: string;
   day: number;
   hour: number;
   label: string;
}

const MAX_BAR_HEIGHT = 10;

@Component({
   selector: 'regor-heatmap-3d',
   template: `
      <div class="h3-wrap" #wrap>
         <canvas #canvas class="h3-canvas"></canvas>
         @if (hovered(); as cell) {
            <div class="h3-tooltip">{{ cell.label }}</div>
         }
         <div class="h3-scale">
            <span>Négyzetméret</span>
            <regor-range-selector
               [value]="squareScale()"
               (rangeChangedDirty)="squareScale.set($event)"
               [min]="0.2"
               [max]="2"
               [step]="0.05"
            />
         </div>
         <span class="h3-hint">Húzás: forgatás · Görgő: nagyítás · Jobb gomb: eltolás</span>
      </div>
   `,
   styleUrl: './heatmap-3d.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [RangeSelectorComponent],
})
export class Heatmap3dComponent {
   private readonly zone = inject(NgZone);
   private readonly destroyRef = inject(DestroyRef);

   public readonly cells = input<IHeatmap3dCell[]>([]);
   public readonly dayCount = input(0);

   public readonly cellClick = output<IHeatmap3dCell>();

   protected readonly hovered = signal<IHeatmap3dCell | null>(null);
   protected readonly squareScale = signal(1);

   private readonly wrap = viewChild.required<ElementRef<HTMLDivElement>>('wrap');
   private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

   private renderer?: WebGLRenderer;
   private scene?: Scene;
   private camera?: PerspectiveCamera;
   private controls?: OrbitControls;
   private mesh?: InstancedMesh;
   private grid?: GridHelper;
   private shownCells: IHeatmap3dCell[] = [];
   private readonly raycaster = new Raycaster();
   private readonly pointer = new Vector2();
   private frame = 0;
   private readonly ready = signal(false);

   constructor() {
      afterNextRender(() => this.init());

      effect(() => {
         const cells = this.cells();
         const days = this.dayCount();
         this.squareScale();
         if (this.ready()) {
            this.rebuild(cells, days);
         }
      });

      this.destroyRef.onDestroy(() => this.dispose());
   }

   private init() {
      const canvas = this.canvas().nativeElement;
      const wrap = this.wrap().nativeElement;

      this.zone.runOutsideAngular(() => {
         const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
         renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
         const scene = new Scene();
         const camera = new PerspectiveCamera(45, 1, 0.1, 500);

         scene.add(new AmbientLight(0xffffff, 1.6));
         const sun = new DirectionalLight(0xffffff, 2.2);
         sun.position.set(-20, 40, 25);
         scene.add(sun);

         const controls = new OrbitControls(camera, canvas);
         controls.enableDamping = false;
         controls.maxPolarAngle = Math.PI / 2.05;
         controls.addEventListener('change', () => this.requestRender());

         this.renderer = renderer;
         this.scene = scene;
         this.camera = camera;
         this.controls = controls;

         canvas.addEventListener('pointermove', this.onPointerMove);
         canvas.addEventListener('pointerleave', this.onPointerLeave);
         canvas.addEventListener('click', this.onClick);

         const observer = new ResizeObserver(() => this.resize());
         observer.observe(wrap);
         this.destroyRef.onDestroy(() => observer.disconnect());

         this.resize();
      });

      this.ready.set(true);
   }

   private rebuild(cells: IHeatmap3dCell[], days: number) {
      const scene = this.scene;
      if (!scene || !this.camera || !this.controls) {
         return;
      }

      if (this.mesh) {
         scene.remove(this.mesh);
         this.mesh.geometry.dispose();
         (this.mesh.material as Material).dispose();
         this.mesh.dispose();
         this.mesh = undefined;
      }
      if (this.grid) {
         scene.remove(this.grid);
         this.grid.geometry.dispose();
         (this.grid.material as Material).dispose();
         this.grid = undefined;
      }

      this.shownCells = cells;
      const depth = 24;
      const xs = Math.min(1, 48 / Math.max(days, 1)) * this.squareScale();
      const width = Math.max(days, 1) * xs;
      const maxCount = cells.reduce((max, cell) => Math.max(max, cell.count), 1);

      const size = Math.max(width, depth);
      const grid = new GridHelper(size, Math.round(size), 0x667788, 0x2a3038);
      grid.scale.set(width / size, 1, depth / size);
      grid.position.set(width / 2, 0, depth / 2);
      scene.add(grid);
      this.grid = grid;

      const geometry = new BoxGeometry(0.82, 1, 0.82);
      geometry.translate(0, 0.5, 0);
      const mesh = new InstancedMesh(
         geometry,
         new MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 }),
         Math.max(cells.length, 1),
      );
      mesh.count = cells.length;
      mesh.frustumCulled = false;

      const dummy = new Object3D();
      const color = new Color();
      cells.forEach((cell, index) => {
         const height = 0.25 + Math.sqrt(cell.count / maxCount) * MAX_BAR_HEIGHT;
         dummy.position.set((cell.day + 0.5) * xs, 0, cell.hour + 0.5);
         dummy.scale.set(xs, height, 1);
         dummy.updateMatrix();
         mesh.setMatrixAt(index, dummy.matrix);
         mesh.setColorAt(index, color.setStyle(cell.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
         mesh.instanceColor.needsUpdate = true;
      }
      scene.add(mesh);
      this.mesh = mesh;

      const vFov = (this.camera.fov * Math.PI) / 180;
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(this.camera.aspect, 0.5));
      const distance = Math.max(width / 2 / Math.tan(hFov / 2), depth / 2 / Math.tan(vFov / 2)) * 1.25 + 8;
      this.camera.far = distance * 10;
      this.camera.updateProjectionMatrix();
      this.controls.target.set(width / 2, 2, depth / 2);
      this.camera.position.set(width / 2, 2 + distance * 0.6, depth / 2 + distance * 0.8);
      this.controls.update();
      this.requestRender();
   }

   private resize() {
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

   private requestRender() {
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

   private pick(event: MouseEvent): IHeatmap3dCell | null {
      if (!this.mesh || !this.camera) {
         return null;
      }
      const rect = this.canvas().nativeElement.getBoundingClientRect();
      this.pointer.set(
         ((event.clientX - rect.left) / rect.width) * 2 - 1,
         -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObject(this.mesh)[0];
      return hit?.instanceId === undefined ? null : (this.shownCells[hit.instanceId] ?? null);
   }

   private readonly onPointerMove = (event: PointerEvent) => {
      if (event.buttons) {
         return;
      }
      const cell = this.pick(event);
      if (cell !== this.hovered()) {
         this.zone.run(() => this.hovered.set(cell));
      }
      this.canvas().nativeElement.style.cursor = cell ? 'pointer' : 'grab';
   };

   private readonly onPointerLeave = () => {
      if (this.hovered()) {
         this.zone.run(() => this.hovered.set(null));
      }
   };

   private readonly onClick = (event: MouseEvent) => {
      const cell = this.pick(event);
      if (cell) {
         this.zone.run(() => this.cellClick.emit(cell));
      }
   };

   private dispose() {
      cancelAnimationFrame(this.frame);
      const canvas = this.canvas().nativeElement;
      canvas.removeEventListener('pointermove', this.onPointerMove);
      canvas.removeEventListener('pointerleave', this.onPointerLeave);
      canvas.removeEventListener('click', this.onClick);
      this.controls?.dispose();
      this.mesh?.geometry.dispose();
      (this.mesh?.material as Material | undefined)?.dispose();
      this.grid?.geometry.dispose();
      (this.grid?.material as Material | undefined)?.dispose();
      this.renderer?.dispose();
   }
}
