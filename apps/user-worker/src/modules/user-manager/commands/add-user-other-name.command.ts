export class AddUserOtherNameCommand {
  constructor(
    public readonly userId: string,
    public readonly otherName: string,
  ) {}
}
