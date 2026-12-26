import type { Comment } from '@app/types/comment.type';
import type { Vote } from '@app/types/vote.type';

export type EventType = 'comment' | 'vote';

export type LiveCommentEvent = {
   type: EventType;
   event: Comment | Vote;
};

/** A live event narrowed to the thread being watched. */
export type ThreadLiveItem = { kind: 'comment'; comment: Comment } | { kind: 'vote'; vote: Vote };

export type TickEvent = {
   readonly eventType: 'COMMENT' | 'TYPING' | 'VOTE' | 'MEDIA';
   readonly voteDirection?: number | null;
   readonly commentId?: string | null;
   readonly threadId?: string | null;
   readonly mediaPath?: string;
   readonly sourceUrl?: string;
};

/** Payload of the `recent_active_users` Socket.IO event. Every message is the whole dataset, so it replaces the local state. */
export type RecentActiveUsersMessage = {
   /** Activity window the snapshot covers, in minutes. */
   windowMinutes: number;
   /** Every forum with at least one active user in the window, sorted by forumId. */
   forums: {
      forumId: string;
      /** Sorted by lastActiveAt descending, then userId ascending. */
      users: { userId: string; lastActiveAt: string }[];
   }[];
   /** ISO 8601 timestamp of when the message was published. */
   updatedAt: string;
};

/** Payload of the `live_threads` Socket.IO event: threads that currently have a Disqus live stream. */
export type LiveThreadsMessage = {
   threads: { threadId: string; forumId: string }[];
   added: string[];
   removed: string[];
   updatedAt: string;
};

/** Payload of the `container_metrics` Socket.IO event: resource usage of one container at one sample time. */
export type ContainerMetricsMessage = {
   /** MongoDB ObjectId string. */
   id: string;
   /** First 12 characters of the Docker container ID. */
   containerId: string;
   /** Container name without the leading "/". */
   containerName: string;
   /** com.docker.compose.service label; falls back to containerName for non-Compose containers. */
   serviceName: string;
   /** com.docker.compose.container-number parsed to 1-based int; 1 when absent. */
   replicaIndex: number;
   /** UTC ISO-8601 timestamp of when this sample was collected. */
   collectedAt: string;
   /** Hostname of the spect-container-monitor instance. */
   collectorHost: string;
   /** % of total host CPU used by this container across all cores. Can exceed 100 on multi-core hosts. */
   cpuUsagePercent: number;
   /** Working-set bytes (usage minus page cache). */
   memoryUsageBytes: number;
   /** Container memory limit in bytes; 0 means unlimited / host total. */
   memoryLimitBytes: number;
   /** memoryUsageBytes / memoryLimitBytes × 100; 0 when memoryLimitBytes is 0. */
   memoryUsagePercent: number;
   /** Cumulative network bytes received since container start. Compute rate by diffing consecutive samples. */
   networkRxBytes: number;
   /** Cumulative network bytes transmitted since container start. */
   networkTxBytes: number;
   /** Cumulative block bytes read since container start. */
   blockReadBytes: number;
   /** Cumulative block bytes written since container start. */
   blockWriteBytes: number;
};
