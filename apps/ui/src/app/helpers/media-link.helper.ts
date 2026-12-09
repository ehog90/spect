import { MediaLinkSource } from '@app/types/media.type';

const HTML_ENTITIES: Record<string, string> = {
   '&amp;': '&',
   '&lt;': '<',
   '&gt;': '>',
   '&quot;': '"',
   '&#39;': "'",
   '&#x27;': "'",
};

function decodeEntities(value: string): string {
   return value.replace(/&(?:amp|lt|gt|quot|#39|#x27);/gi, (entity) => HTML_ENTITIES[entity.toLowerCase()] ?? entity);
}

function safeDecodeUri(value: string): string {
   try {
      return decodeURIComponent(value);
   } catch {
      return value;
   }
}

/** Comparable form of a URL: no entities, escapes, protocol, "www." or trailing slash. */
function normalizeUrl(value: string): string {
   return safeDecodeUri(decodeEntities(value).trim())
      .toLowerCase()
      .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/+$/, '');
}

function escapeRegExp(value: string): string {
   return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripTags(html: string): string {
   return html.replace(/<[^>]*>/g, '');
}

const YOUTUBE_ID_REGEX = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/vi\/)([\w-]{11})(?![\w-])/i;
const MIN_FILE_KEY_LENGTH = 16;

/** Identifiers that tie a link to a picture even when the link is spelled differently (youtu.be vs youtube.com, .gif vs .webp). */
function getMediaKeys(source: MediaLinkSource): string[] {
   const keys: string[] = [];
   const decodedUrl = safeDecodeUri(decodeEntities(source.url ?? ''));
   const decodedThumbnail = safeDecodeUri(decodeEntities(source.thumbnailUrl ?? ''));

   const normalizedUrl = normalizeUrl(decodedUrl);
   if (normalizedUrl) {
      keys.push(normalizedUrl);
   }
   for (const candidate of [decodedUrl, decodedThumbnail]) {
      const youtubeId = YOUTUBE_ID_REGEX.exec(candidate)?.[1];
      if (youtubeId) {
         keys.push(youtubeId.toLowerCase());
      }
   }

   const fileNames = [source.name ?? '', decodedUrl.split(/[?#]/)[0].split('/').pop() ?? ''];
   for (const fileName of fileNames) {
      const stem = fileName.replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase();
      if (stem.length >= MIN_FILE_KEY_LENGTH) {
         keys.push(stem);
      }
   }
   return keys;
}

/** Removes links (and bare URLs) pointing at pictures that are already displayed next to the comment. */
export function removeMediaUrlsFromHtml(html: string, sources: MediaLinkSource[]): string {
   const keys = [...new Set(sources.flatMap(getMediaKeys))];
   if (keys.length === 0) {
      return html;
   }
   const matchesMedia = (candidate: string): boolean => {
      const normalizedCandidate = normalizeUrl(candidate);
      return normalizedCandidate.length > 0 && keys.some((key) => normalizedCandidate.includes(key));
   };

   let result = html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (anchor, attrs: string, content: string) => {
      const href = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      return matchesMedia(href?.[1] ?? href?.[2] ?? '') || matchesMedia(stripTags(content)) ? '' : anchor;
   });

   const urls = sources.map((source) => source.url).filter((url): url is string => !!url);
   if (urls.length > 0) {
      const bareUrlRegex = new RegExp(
         urls.map((url) => escapeRegExp(decodeEntities(url)).replace(/&/g, '(?:&|&amp;)')).join('|'),
         'gi',
      );
      result = result
         .split(/(<[^>]*>)/)
         .map((part) => (part.startsWith('<') ? part : part.replace(bareUrlRegex, '')))
         .join('');
   }

   return result
      .replace(/<p\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '')
      .replace(/(?:\s|&nbsp;|<br\s*\/?>)+$/gi, '');
}

