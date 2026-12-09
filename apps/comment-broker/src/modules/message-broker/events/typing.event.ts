import { LiveTypingBody } from '@ehog90/spect-entities';

export class TypingEvent {
  constructor(
    public readonly typing: LiveTypingBody,
    public readonly forumId: string,
  ) {}
}
