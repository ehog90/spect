export type Small = {
  permalink: string;
  cache: string;
};

export type Large = {
  permalink: string;
  cache: string;
};

export type Avatar = {
  small: Small;
  isCustom: boolean;
  permalink: string;
  cache: string;
  large: Large;
};
