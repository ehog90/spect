import { WordCloudFrameRequest, WordCloudLayout } from '@app/types/word-cloud.type';
import { layoutWordCloud } from '@helpers/word-cloud-layout.helper';

const SECTION_PADDING_PX = 40;
// Height taken by the search row above the cloud (field, gap and margin).
const SEARCH_ROW_PX = 46;
const MARGIN_PX = 10;

type ParsedViewBox = [number, number, number, number];

const parseViewBox = (viewBox: string) => viewBox.split(' ').map(Number) as ParsedViewBox;

/**
 * Centers the view box on the origin, where the most frequent word sits, so that word stays in the middle of the
 * drawing while the others move around it.
 */
function centerOnTopWord(layout: WordCloudLayout): WordCloudLayout {
   const [minX, minY, width, height] = parseViewBox(layout.viewBox);
   const viewWidth = 2 * Math.max(-minX, minX + width);
   const viewHeight = 2 * Math.max(-minY, minY + height);
   return {
      ...layout,
      viewBox: `${-viewWidth / 2} ${-viewHeight / 2} ${viewWidth} ${viewHeight}`,
      width: viewWidth,
      height: viewHeight,
   };
}

/**
 * Gives the layout a view box of the box's size centered on the top word, so the scale stays the same from frame to
 * frame. It only grows (keeping the box's aspect) when the words still overflow the box.
 */
function fitToBox(layout: WordCloudLayout, box: { width: number; height: number }): WordCloudLayout {
   const { width, height } = centerOnTopWord(layout);
   const aspect = box.width / box.height;
   const viewWidth = Math.max(box.width, width, height * aspect) + MARGIN_PX * 2;
   const viewHeight = viewWidth / aspect;
   return {
      ...layout,
      viewBox: `${-viewWidth / 2} ${-viewHeight / 2} ${viewWidth} ${viewHeight}`,
      width: viewWidth,
      height: viewHeight,
   };
}

/**
 * Lays out the frames of one on-screen cloud. Each frame starts from the previous one of the same box, so the words
 * that stay keep their spot when it is still free and the fitting starts at the scale that fitted last time.
 */
export class WordCloudFrameLayouter {
   private previous: { layout: WordCloudLayout; width: number; height: number | null } | null = null;

   public layout({ words, widths, width, height }: WordCloudFrameRequest): WordCloudLayout | null {
      const before =
         this.previous && this.previous.width === width && this.previous.height === height
            ? this.previous
            : null;
      const maxWidth = Math.max(width - SECTION_PADDING_PX, 240);
      const box = height === null ? null : { width: maxWidth, height: Math.max(height - SEARCH_ROW_PX, 120) };
      const layout = layoutWordCloud(words, {
         measure: (text) => widths[text] ?? text.length * 0.5,
         maxWidth,
         maxHeight: box?.height,
         // Spread the words like the box, so a narrow box is filled top to bottom rather than left empty.
         spiralAspect: box ? Math.min(Math.max(box.width / box.height, 0.8), 2.5) : undefined,
         minFontSize: Math.min(Math.max(maxWidth * 0.016, 11), 15),
         maxFontSize: Math.min(Math.max(maxWidth * 0.15, 40), 130),
         anchors: before ? new Map(before.layout.words.map((word) => [word.word, word])) : undefined,
         initialScale: before?.layout.scale,
      });
      if (!layout) {
         return null;
      }
      const framed = box ? fitToBox(layout, box) : centerOnTopWord(layout);
      this.previous = { layout: framed, width, height };
      return framed;
   }
}
