export type Metadata = {
  create_method: string;
  thumbnail: string;
};

export type Medium = {
  providerName: string;
  resolvedUrl: string;
  thumbnailUrl: string;
  htmlHeight?: number;
  id: string;
  thumbnailWidth: number;
  title: string;
  htmlWidth?: number;
  mediaType: string;
  html: string;
  location: string;
  type: string;
  metadata: Metadata;
  urlRedirect: string;
  description: string;
  post: string;
  thumbnailURL: string;
  thread: string;
  forum: string;
  url: string;
  resolvedUrlRedirect: string;
  thumbnailHeight: number;
};
