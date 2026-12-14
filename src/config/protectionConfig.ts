/**
 * protectionConfig.ts
 * Centralized PUBG Mobile protection (Armor & Helmet) damage reduction config
 * and TTK/STK calculation helpers.
 *
 * Edit the values below if PUBG Mobile balance patches change protection
 * percentages or headshot multipliers.
 */

export type ProtectionLevel = 0 | 1 | 2 | 3;
export type HitZone = 'chest' | 'head';

export interface ProtectionTier {
  level: ProtectionLevel;
  label: string;
  shortLabel: string;
  /** Fraction of incoming damage reduced (e.g. 0.30 = 30% damage reduction) */
  damageReduction: number;
}

/** Standard PUBG Mobile player health pool */
export const BASE_PLAYER_HP = 100;

/** Damage multipliers by hit zone before armor/helmet reduction */
export const HIT_ZONE_MULTIPLIERS: Record<HitZone, number> = {
  chest: 1.0,
  head: 2.0,
};

/**
 * PUBG Mobile Vest / Body Armor damage reduction tiers (used for Chest hits):
 *  - None: 0% reduction
 *  - Lv1 (Police Vest Lv.1): 30% reduction
 *  - Lv2 (Police Vest Lv.2): 40% reduction
 *  - Lv3 (Military Vest Lv.3): 55% reduction
 */
export const ARMOR_PROTECTION_TIERS: readonly ProtectionTier[] = [
  { level: 0, label: 'No Armor', shortLabel: 'None', damageReduction: 0 },
  { level: 1, label: 'Level 1',  shortLabel: 'Lv1',  damageReduction: 0.30 },
  { level: 2, label: 'Level 2',  shortLabel: 'Lv2',  damageReduction: 0.40 },
  { level: 3, label: 'Level 3',  shortLabel: 'Lv3',  damageReduction: 0.55 },
];

/**
 * PUBG Mobile Helmet damage reduction tiers (used for Head hits):
 *  - None: 0% reduction
 *  - Lv1 (Motorcycle Helmet Lv.1): 30% reduction
 *  - Lv2 (Military Helmet Lv.2): 40% reduction
 *  - Lv3 (Spetsnaz Helmet Lv.3): 55% reduction
 */
export const HELMET_PROTECTION_TIERS: readonly ProtectionTier[] = [
  { level: 0, label: 'No Helmet', shortLabel: 'None', damageReduction: 0 },
  { level: 1, label: 'Level 1',   shortLabel: 'Lv1',  damageReduction: 0.30 },
  { level: 2, label: 'Level 2',   shortLabel: 'Lv2',  damageReduction: 0.40 },
  { level: 3, label: 'Level 3',   shortLabel: 'Lv3',  damageReduction: 0.55 },
];

export function getProtectionTiersForHitZone(hitZone: HitZone): readonly ProtectionTier[] {
  return hitZone === 'chest' ? ARMOR_PROTECTION_TIERS : HELMET_PROTECTION_TIERS;
}

export function getProtectionTier(hitZone: HitZone, level: ProtectionLevel): ProtectionTier {
  const tiers = getProtectionTiersForHitZone(hitZone);
  return tiers.find((t) => t.level === level) ?? tiers[0];
}

export function calculateEffectiveHitDamage(
  baseDamage: number,
  hitZone: HitZone,
  protectionLevel: ProtectionLevel,
): number {
  const tier = getProtectionTier(hitZone, protectionLevel);
  const zoneMult = HIT_ZONE_MULTIPLIERS[hitZone];
  return baseDamage * zoneMult * (1 - tier.damageReduction);
}

export interface TTKDistanceContext {
  /** Target distance in meters (0 = point-blank / no falloff or flight delay) */
  distanceM: number;
  /** Weapon effective range in meters (used for damage drop-off) */
  effectiveRange: number;
  /** Weapon muzzle velocity in m/s (used for bullet travel time) */
  bulletSpeed?: number;
}

/** Standard engagement distances for target condition selection */
export const TARGET_DISTANCES: readonly number[] = [0, 50, 100, 200, 300];

/**
 * Damage multiplier at a given distance based on the weapon's effective range.
 * Full damage holds up to 25% of effectiveRange, then decays smoothly to a 60% floor
 * at 125% of effectiveRange.
 */
export function calculateDistanceDamageMultiplier(
  distanceM: number,
  effectiveRange: number,
): number {
  if (distanceM <= 0 || effectiveRange <= 0) return 1;
  const falloffStart = effectiveRange * 0.25;
  if (distanceM <= falloffStart) return 1;
  const progress = Math.min(1, (distanceM - falloffStart) / effectiveRange);
  return 1 - progress * 0.4;
}

export interface TTKMetrics {
  tier: ProtectionTier;
  effectiveHitDamage: number;
  shotsToKill: number;
  ttkMs: number;
  flightTimeMs: number;
  distanceDamageMultiplier: number;
}

export function calculateTTKMetrics(
  baseDamage: number,
  fireRateRps: number,
  hitZone: HitZone,
  protectionLevel: ProtectionLevel,
  distanceContext?: TTKDistanceContext,
): TTKMetrics {
  const tier = getProtectionTier(hitZone, protectionLevel);
  const distanceDamageMultiplier = distanceContext
    ? calculateDistanceDamageMultiplier(distanceContext.distanceM, distanceContext.effectiveRange)
    : 1;
  const adjustedBaseDamage = baseDamage * distanceDamageMultiplier;
  const rawHitDamage = calculateEffectiveHitDamage(adjustedBaseDamage, hitZone, protectionLevel);
  const safeHitDamage = Math.max(0.1, rawHitDamage);
  const shotsToKill = Math.ceil(BASE_PLAYER_HP / safeHitDamage);
  const msPerShot = 1000 / Math.max(0.1, fireRateRps);
  const flightTimeMs =
    distanceContext && distanceContext.distanceM > 0 && distanceContext.bulletSpeed
      ? Math.round((distanceContext.distanceM / Math.max(200, distanceContext.bulletSpeed)) * 1000)
      : 0;
  const ttkMs = Math.round((shotsToKill - 1) * msPerShot) + flightTimeMs;

  return {
    tier,
    effectiveHitDamage: Math.round(rawHitDamage * 10) / 10,
    shotsToKill,
    ttkMs,
    flightTimeMs,
    distanceDamageMultiplier: Math.round(distanceDamageMultiplier * 100) / 100,
  };
}
