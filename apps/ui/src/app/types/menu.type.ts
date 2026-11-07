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
