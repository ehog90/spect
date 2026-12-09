export class SetUserLabelCommand {
  constructor(
    public readonly userId: string,
    public readonly label: string,
  ) {}
}
