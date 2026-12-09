/// <reference lib="webworker" />
import { WordCloudWorkerMessage, WordCloudWorkerResult } from '@app/types/word-cloud.type';
import { WordCloudFrameLayouter } from '@helpers/word-cloud-frame.helper';

/** One layouter per cloud on screen, as each starts from its own previous frame. */
const layouters = new Map<number, WordCloudFrameLayouter>();

addEventListener('message', ({ data }: MessageEvent<WordCloudWorkerMessage>) => {
   if (data.type === 'dispose') {
      layouters.delete(data.client);
      return;
   }
   let layouter = layouters.get(data.client);
   if (!layouter) {
      layouter = new WordCloudFrameLayouter();
      layouters.set(data.client, layouter);
   }
   const result: WordCloudWorkerResult = { client: data.client, layout: layouter.layout(data.request) };
   postMessage(result);
});
