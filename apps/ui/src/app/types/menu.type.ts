import type { IconName } from '@fortawesome/fontawesome-svg-core';

export type MenuItem = {
   icon: IconName;
   label: string;
   link: string[];
};

export type MenuSection = {
   items: MenuItem[];
   title: string;
};

/** One tile of `regor-action-menu`: a Font Awesome icon or one of the app's own glyphs, and a short label. */
export type ActionMenuItem = {
   label: string;
   icon?: IconName;
   glyph?: 'disqus' | 'speech';
   run: () => void;
};

export type ActionMenuSection = {
   title?: string;
   items: ActionMenuItem[];
};
