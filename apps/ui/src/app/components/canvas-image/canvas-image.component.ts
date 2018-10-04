import {AfterViewInit, Component, ElementRef, Input, ViewChild} from '@angular/core';
import quantize from 'quantize';

@Component({
  selector: 'regor-canvas-image',
  templateUrl: './canvas-image.component.html',
  styleUrls: ['./canvas-image.component.scss']
})
export class CanvasImageComponent implements AfterViewInit {

  constructor() { }

  @Input() public source: string;
  @Input() public canvasClass: string;
  @ViewChild("imageCanvas") public canvas: ElementRef<HTMLCanvasElement>;

  public ngAfterViewInit() {
    const image: HTMLImageElement = new Image();
    image.src = this.source;
    image.crossOrigin = "Anonymous";
    image.onload = () => {
      this.canvas.nativeElement.width = image.width;
      this.canvas.nativeElement.height = image.height;
      const ctx: CanvasRenderingContext2D = this.canvas.nativeElement.getContext("2d");
      console.log(image.width);
      ctx.drawImage(image, 0, 0, image.width, image.height, 0, 0, image.width, image.height);
      const imageData = ctx.getImageData(0, 0, image.width, image.height);
     // console.log(this.getPalette(ctx, image.width, image.height));
    };
  }

  private getPalette(context: CanvasRenderingContext2D, width: number, height: number, colorCount = 10, quality = 10) {
    // Create custom CanvasImage object;
    const imageData = context.getImageData(0, 0, width, height);
    const pixels = imageData.data;
    const pixelCount = width * height;

    // Store the RGB values in an array format suitable for quantize function
    const pixelArray = [];
    for (let i = 0, offset, r, g, b, a; i < pixelCount; i = i + quality) {
      offset = i * 4;
      r = pixels[offset + 0];
      g = pixels[offset + 1];
      b = pixels[offset + 2];
      a = pixels[offset + 3];

      // If pixel is mostly opaque and not white
      if (a >= 125) {
        if (!(r > 250 && g > 250 && b > 250)) {
          pixelArray.push([r, g, b]);
        }
      }
    }

    // Send array to quantize function which clusters values
    // using median cut algorithm
    const cmap = quantize(pixelArray, colorCount);
    const palette = cmap.palette();
    return palette;
  }

}
