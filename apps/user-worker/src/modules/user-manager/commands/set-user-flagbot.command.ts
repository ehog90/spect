export class SetUserFlagbotCommand {
  constructor(
    public readonly userId: string,
    public readonly flagbot: boolean,
  ) {}
}
