// This character's tuning: how far parts twist, how far hair parts swing, and what
// the studio starts with. The engine in src/lib/mesh knows none of these names.
/** Parts that twist about their own axis, and their largest twist either way in degrees: flat
 * textures stay readable up to here. The head's twist is the head turn. */
export const TWIST_LIMITS: Record<string, number> = {
  head: 24,
  spine: 35,
  wristL: 60,
  wristR: 60,
  footL: 60,
  footR: 60,
};

/** Largest angle either way, in degrees, of the loose parts on her head. */
export const HAIR_LIMITS: Partial<Record<string, number>> = {
  hairBack: 15,
  lockL: 18,
  lockR: 15,
  bangs: 10,
  bowKnot: 10,
  bowL: 24,
  bowR: 24,
  tieL: 35,
  tieR: 35,
};

/** Variants the studio starts with, over the rig's own defaults: her mouth is shut. */
export const START_SKINS: Record<string, string> = { mouth: "closed" };
