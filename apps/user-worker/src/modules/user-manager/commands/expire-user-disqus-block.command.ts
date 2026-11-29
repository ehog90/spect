// Dispatched by the replica that claimed the user's expiry from Redis.
export class ExpireUserDisqusBlockCommand {
  constructor(public readonly userId: string) {}
}
