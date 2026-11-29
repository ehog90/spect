export class RemoveUserOtherNameCommand {
  constructor(
    public readonly userId: string,
    public readonly otherName: string,
  ) {}
}
