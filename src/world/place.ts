import type { Level } from './level';

/** What the game needs to know about a map. */
export interface Place {
  level: Level;
  /** Walking grid: x0, z0, width, depth. */
  nav: [number, number, number, number];
  /** Sky visibility 0..1. */
  sky: (x: number, y: number, z: number) => number;
  /** Rectangles without rain. */
  roofs: Array<[number, number, number, number]>;
  /** High grass to hide in: x, z, radius. */
  cover?: Array<[number, number, number]>;
  /** Without the lamp the player is hard to see wherever no light falls. */
  dark?: boolean;
  /** True where footsteps ring on metal. */
  hall: (z: number, x: number) => boolean;
  /** Slow camera for the title: x, y, z, yaw, pitch. */
  view: (t: number) => [number, number, number, number, number];
}
