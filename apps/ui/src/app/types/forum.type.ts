export type WatchedForum = {
   disqusID: string;
   name?: string;
   deactivated?: boolean;
   /** The spect-ai-pipeline steps switched on for the forum's comments; missing: all off. */
   aiPipeline?: AiPipelineFlags | null;
   visualData: VisualData;
};

/** The steps of spect-ai-pipeline, as named in the API. */
export type AiPipelineStep = 'geolocation';

export type AiPipelineFlags = Partial<Record<AiPipelineStep, boolean>>;

export type VisualData = {
   backgroundColor: string;
   foregroundColor: string;
   icon?: string;
};

export type ForumAndCount = {
   forumId: string;
   count: number;
};
