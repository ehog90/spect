import { Comment } from '@app/types/comment.type';
import { TickEvent } from '@app/types/live.type';
import { Vote } from '@app/types/vote.type';

type SimulatedRoom = 'comments' | 'ticks' | 'votes' | 'regorings';

export type LiveSimulationSinks = {
   emitComment: (comment: Comment) => void;
   emitRegoring: (comment: Comment) => void;
   emitTick: (tick: TickEvent) => void;
   emitVote: (vote: Vote) => void;
   isRoomActive: (room: SimulatedRoom) => boolean;
};

type SimulatedUser = {
   displayName: string;
   userId: string;
   userName: string;
};

const SIMULATED_FORUMS = ['preshaz-1'];

const SIMULATED_MESSAGES = [
   'Ez tényleg így van?',
   'Köszi, ezt nem tudtam!',
   'Szerintem ez nem teljesen igaz.',
   'Nekem is ugyanez a problémám volt.',
   'Próbáltad már újraindítani?',
   'Ez így elsőre jónak tűnik.',
   'Valaki tudja, mikor jön a frissítés?',
   'Tegnap óta figyelem ezt a szálat.',
];

const SIMULATED_THREADS = [
   { threadId: 'sim-thread-1', name: 'Hogy tetszik az új dizájn?', slug: 'hogy-tetszik-az-uj-dizajn' },
   {
      threadId: 'sim-thread-2',
      name: 'Melyik böngészőt használjátok?',
      slug: 'melyik-bongeszot-hasznaljatok',
   },
   { threadId: 'sim-thread-3', name: 'Heti off-topic', slug: 'heti-off-topic' },
];

const SIMULATED_USERS: SimulatedUser[] = [
   { userName: 'kovacsbela', displayName: 'Kovács Béla', userId: 'sim-user-1' },
   { userName: 'nagygabi', displayName: 'Nagy Gabi', userId: 'sim-user-2' },
   { userName: 'szabolika', displayName: 'Szabolcsika', userId: 'sim-user-3' },
   { userName: 'tothjozsi88', displayName: 'TóthJózsi88', userId: 'sim-user-4' },
];

function pickRandom<T>(items: readonly T[]): T {
   return items[Math.floor(Math.random() * items.length)];
}

/**
 * Generates fake live traffic (comments, votes, typings) for development,
 * so the UI can be tried without a running live backend.
 */
export class LiveDataSimulator {
   // #region Properties (2)

   private idCounter = 0;
   private timer?: ReturnType<typeof setTimeout>;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(private readonly sinks: LiveSimulationSinks) {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public start() {
      if (this.timer !== undefined) {
         return;
      }
      this.scheduleNext(300);
   }

   public stop() {
      clearTimeout(this.timer);
      this.timer = undefined;
   }

   // #endregion Public Methods (2)

   // #region Private Methods (6)

   private emitCommentEvent() {
      const forumId = pickRandom(SIMULATED_FORUMS);
      const thread = pickRandom(SIMULATED_THREADS);
      const message = pickRandom(SIMULATED_MESSAGES);
      const commentId = this.nextId('comment');
      const comment: Comment = {
         forumId,
         threadBody: {
            threadId: thread.threadId,
            name: thread.name,
            link: `https://disqus.com/home/discussion/${forumId}/${thread.slug}/`,
            created: new Date(),
            slug: thread.slug,
         },
         unsavedMedia: [],
         images: null,
         commentBody: {
            disqusId: commentId,
            author: pickRandom(SIMULATED_USERS),
            message: {
               raw: message,
               formatted: `<p>${message}</p>`,
               hash: Math.random().toString(16).slice(2).padEnd(32, '0'),
            },
            time: new Date(),
         },
         votesData: { upvotes: [], downvotes: [] },
      };
      if (this.sinks.isRoomActive('comments')) {
         this.sinks.emitComment(comment);
      }
      if (this.sinks.isRoomActive('regorings')) {
         this.sinks.emitRegoring(comment);
      }
      this.emitTick({ eventType: 'COMMENT', voteDirection: null, commentId, threadId: thread.threadId });
   }

   private emitRandomEvent() {
      const roll = Math.random();
      if (roll < 0.3) {
         this.emitTypingEvent();
      } else if (roll < 0.55) {
         this.emitCommentEvent();
      } else {
         this.emitVoteEvent();
      }
   }

   private emitTick(tick: TickEvent) {
      if (this.sinks.isRoomActive('ticks')) {
         this.sinks.emitTick(tick);
      }
   }

   private emitTypingEvent() {
      const thread = pickRandom(SIMULATED_THREADS);
      this.emitTick({
         eventType: 'TYPING',
         voteDirection: null,
         commentId: this.nextId('typing'),
         threadId: thread.threadId,
      });
   }

   private emitVoteEvent() {
      const thread = pickRandom(SIMULATED_THREADS);
      const direction = Math.random() < 0.75 ? 1 : -1;
      const commentId = this.nextId('comment');
      if (this.sinks.isRoomActive('votes')) {
         this.sinks.emitVote({
            forumId: pickRandom(SIMULATED_FORUMS),
            commentId,
            voteId: this.nextId('vote'),
            threadId: thread.threadId,
            vote: direction,
            votePrev: 0,
            recipientUserId: pickRandom(SIMULATED_USERS).userId,
            voterUserId: pickRandom(SIMULATED_USERS).userId,
         });
      }
      this.emitTick({ eventType: 'VOTE', voteDirection: direction, commentId, threadId: thread.threadId });
   }

   private scheduleNext(delay = 700 + Math.random() * 2300) {
      this.timer = setTimeout(() => {
         this.emitRandomEvent();
         this.scheduleNext();
      }, delay);
   }

   // #endregion Private Methods (6)

   // #region Private Accessors (1)

   private nextId(prefix: string) {
      return `sim-${prefix}-${++this.idCounter}`;
   }

   // #endregion Private Accessors (1)
}
