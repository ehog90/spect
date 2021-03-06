import { resolve } from 'path';

export async function wait(waitMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(), waitMs);
  });
}
