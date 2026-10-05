export class NewThreadEvent {
  constructor(
    public readonly threadId: string,
    public readonly forumId: string,
  ) {}
}
