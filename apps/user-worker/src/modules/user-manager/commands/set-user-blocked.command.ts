export class SetUserBlockedCommand {
  constructor(
    public readonly userId: string,
    public readonly blocked: boolean,
  ) {}
}
