import type { Event } from '../../src/lib/events';

export interface Source {
  name: string;
  /** Downloads raw items (network only; no interpretation). */
  fetch(): Promise<unknown[]>;
  /** Turns raw items into Events; items that can't be mapped are skipped. */
  parse(raw: unknown[]): Event[];
}
