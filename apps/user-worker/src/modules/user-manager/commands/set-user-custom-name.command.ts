export class SetUserCustomNameCommand {
  constructor(
    public readonly userId: string,
    public readonly customName: string,
  ) {}
}
