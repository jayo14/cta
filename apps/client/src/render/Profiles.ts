import type { Quality } from './Renderer';

/**
 * Graphics profiles as data. Everything that scales with the quality setting should read from here,
 * so the three tiers can be tuned in one place against the budgets in docs/TECHNICAL_ARCHITECTURE.md.
 */
export interface GraphicsProfile {
  /** full-detail foliage is drawn within this distance (m) */
  foliageNear: number;
  /** low-poly foliage proxies are drawn out to this distance (m); nothing beyond */
  foliageFar: number;
  /** ground cover (bushes) draw distance (m) */
  groundCover: number;
  /** foliage casts shadows only within this distance (m) */
  foliageShadow: number;
  /** people and vehicles cast shadows only within this distance of the camera (m) */
  actorShadow: number;
  /** building tiles further than this (m, to the tile's bounds) draw as one flat-coloured mesh */
  buildingFar: number;
  /** live grass: number of tufts in one draw call, and how far from the camera they reach (m) */
  grassTufts: number;
  grassReach: number;
  /** ground without relief mapping */
  simpleGround: boolean;
}

export const PROFILES: Record<Quality, GraphicsProfile> = {
  low: { foliageNear: 110, foliageFar: 550, groundCover: 90, foliageShadow: 60, actorShadow: 30, buildingFar: 350, grassTufts: 3000, grassReach: 18, simpleGround: true },
  medium: { foliageNear: 180, foliageFar: 850, groundCover: 140, foliageShadow: 110, actorShadow: 55, buildingFar: 550, grassTufts: 11000, grassReach: 32, simpleGround: false },
  high: { foliageNear: 280, foliageFar: 1300, groundCover: 220, foliageShadow: 180, actorShadow: 90, buildingFar: 800, grassTufts: 24000, grassReach: 46, simpleGround: false },
};
