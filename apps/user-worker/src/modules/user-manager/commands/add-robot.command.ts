export class AddRobotCommand {
  constructor(
    public readonly apiKey: string | null,
    public readonly accessToken: string | null,
    public readonly secret: string | null,
    public readonly notes: string | null,
  ) {}
}
