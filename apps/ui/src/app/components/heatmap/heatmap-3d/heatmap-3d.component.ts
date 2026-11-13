import {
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
   CanvasTexture,
   DirectionalLight,
   GridHelper,
   Group,
   InstancedMesh,
   Material,
   MeshStandardMaterial,
   Object3D,
   PerspectiveCamera,
   Raycaster,
   Scene,
   Sprite,
   SpriteMaterial,
   SRGBColorSpace,
   Vector2,
   WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';

export type Heatmap3dCell = {
   count: number;
   color: string;
   day: number;
   hour: number;
   label: string;
};

const MAX_BAR_HEIGHT = 10;
const MIN_LABEL_SIZE = 0.28;
const MAX_LABEL_SIZE = 0.8;
const LABEL_FONT_PX = 64;
const LABEL_CANVAS_HEIGHT = 80;

@Component({
   selector: 'regor-heatmap-3d',
   template: `
      <div class="h3-wrap" #wrap>
         <canvas #canvas class="h3-canvas"></canvas>
         @if (hovered(); as cell) {
            <div class="h3-tooltip">{{ cell.label }}</div>
         }
         <div class="h3-scale">
            <span>Oszlopméret</span>
            <regor-range-selector
               [value]="squareScale()"
               (rangeChangedDirty)="squareScale.set($event)"
               [min]="0.2"
               [max]="1"
               [step]="0.05"
            />
         </div>
         <span class="h3-hint">Húzás: forgatás · Görgő: nagyítás · Jobb gomb: eltolás</span>
      </div>
   `,
   styleUrl: './heatmap-3d.component.scss',
   imports: [RangeSelectorComponent],
})
export class Heatmap3dComponent {
   private readonly zone = inject(NgZone);
   private readonly destroyRef = inject(DestroyRef);

   public readonly cells = input<Heatmap3dCell[]>([]);
   public readonly dayCount = input(0);
   // Counts at or above this reach the full bar height; same threshold as the color scale.
   public readonly maxCount = input(1);

   public readonly cellClick = output<Heatmap3dCell>();

   protected readonly hovered = signal<Heatmap3dCell | null>(null);
   protected readonly squareScale = signal(1);

   private readonly wrap = viewChild.required<ElementRef<HTMLDivElement>>('wrap');
   private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

   private renderer?: WebGLRenderer;
   private scene?: Scene;
   private camera?: PerspectiveCamera;
   private controls?: OrbitControls;
   private mesh?: InstancedMesh;
   private grid?: GridHelper;
   private labels?: Group;
   private labelTextures: CanvasTexture[] = [];
   private labelMaterials: SpriteMaterial[] = [];
   private shownCells: Heatmap3dCell[] = [];
   private readonly raycaster = new Raycaster();
   private readonly pointer = new Vector2();
   private frame = 0;
   private readonly ready = signal(false);

   constructor() {
      afterNextRender(() => this.init());

      effect(() => {
         const cells = this.cells();
         const days = this.dayCount();
         const maxCount = this.maxCount();
         this.squareScale();
         if (this.ready()) {
            this.rebuild(cells, days, maxCount);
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

         scene.add(new AmbientLight(0xffffff, 0.9));
         const sun = new DirectionalLight(0xffffff, 1.5);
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

   private rebuild(cells: Heatmap3dCell[], days: number, colorMax: number) {
      const scene = this.scene;
      if (!scene || !this.camera || !this.controls) {
         return;
      }

      this.disposeScene();

      this.shownCells = cells;
      const depth = 24;
      // Columns fill their whole grid cell by default; the scale only shrinks them around the cell center.
      const xs = Math.min(1, 48 / Math.max(days, 1));
      const shrink = this.squareScale();
      const columnWidth = xs * shrink;
      const width = Math.max(days, 1) * xs;
      const heightMax = Math.max(colorMax, 1);

      const size = Math.max(width, depth);
      const grid = new GridHelper(size, Math.round(size), 0x667788, 0x2a3038);
      grid.scale.set(width / size, 1, depth / size);
      grid.position.set(width / 2, 0, depth / 2);
      scene.add(grid);
      this.grid = grid;

      const geometry = new BoxGeometry(1, 1, 1);
      geometry.translate(0, 0.5, 0);
      const mesh = new InstancedMesh(
         geometry,
         new MeshStandardMaterial({ roughness: 0.55, metalness: 0 }),
         Math.max(cells.length, 1),
      );
      mesh.count = cells.length;
      mesh.frustumCulled = false;

      const labels = new Group();
      const labelMaterials = new Map<number, SpriteMaterial>();
      const dummy = new Object3D();
      const color = new Color();
      cells.forEach((cell, index) => {
         const height = 0.25 + Math.sqrt(Math.min(cell.count, heightMax) / heightMax) * MAX_BAR_HEIGHT;
         const x = (cell.day + 0.5) * xs;
         dummy.position.set(x, 0, cell.hour + 0.5);
         dummy.scale.set(columnWidth, height, shrink);
         dummy.updateMatrix();
         mesh.setMatrixAt(index, dummy.matrix);
         mesh.setColorAt(index, color.setStyle(cell.color));

         const digits = String(cell.count).length;
         const aspect = digits * 0.62 + 0.3;
         const labelHeight = Math.min(MAX_LABEL_SIZE, (columnWidth * 0.95) / aspect);
         if (labelHeight < MIN_LABEL_SIZE) {
            return;
         }
         let material = labelMaterials.get(cell.count);
         if (!material) {
            material = this.createLabelMaterial(cell.count);
            labelMaterials.set(cell.count, material);
         }
         const sprite = new Sprite(material);
         sprite.scale.set(labelHeight * aspect, labelHeight, 1);
         sprite.position.set(x, height + labelHeight * 0.6, cell.hour + 0.5);
         labels.add(sprite);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
         mesh.instanceColor.needsUpdate = true;
      }
      scene.add(mesh);
      scene.add(labels);
      this.mesh = mesh;
      this.labels = labels;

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

   private createLabelMaterial(count: number): SpriteMaterial {
      const text = String(count);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      const font = `700 ${LABEL_FONT_PX}px sans-serif`;
      if (context) {
         context.font = font;
         canvas.width = Math.ceil(context.measureText(text).width) + 24;
         canvas.height = LABEL_CANVAS_HEIGHT;
         context.font = font;
         context.textAlign = 'center';
         context.textBaseline = 'middle';
         context.lineJoin = 'round';
         context.lineWidth = 10;
         context.strokeStyle = 'rgba(255, 255, 255, 0.95)';
         context.strokeText(text, canvas.width / 2, canvas.height / 2);
         context.fillStyle = '#14171a';
         context.fillText(text, canvas.width / 2, canvas.height / 2);
      }
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      const material = new SpriteMaterial({
         map: texture,
         transparent: true,
         depthWrite: false,
         toneMapped: false,
      });
      this.labelTextures.push(texture);
      this.labelMaterials.push(material);
      return material;
   }

   private disposeScene() {
      if (this.mesh) {
         this.scene?.remove(this.mesh);
         this.mesh.geometry.dispose();
         (this.mesh.material as Material).dispose();
         this.mesh.dispose();
         this.mesh = undefined;
      }
      if (this.grid) {
         this.scene?.remove(this.grid);
         this.grid.geometry.dispose();
         (this.grid.material as Material).dispose();
         this.grid = undefined;
      }
      if (this.labels) {
         this.scene?.remove(this.labels);
         this.labels = undefined;
      }
      this.labelTextures.forEach((texture) => texture.dispose());
      this.labelMaterials.forEach((material) => material.dispose());
      this.labelTextures = [];
      this.labelMaterials = [];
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

   private pick(event: MouseEvent): Heatmap3dCell | null {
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
      this.disposeScene();
      this.renderer?.dispose();
   }
}
