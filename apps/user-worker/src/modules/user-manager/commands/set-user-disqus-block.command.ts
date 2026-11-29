import { UserBlockType } from '@ehog90/spect-entities';

export class SetUserDisqusBlockCommand {
  constructor(
    public readonly userId: string,
    public readonly type: UserBlockType,
  ) {}
}
