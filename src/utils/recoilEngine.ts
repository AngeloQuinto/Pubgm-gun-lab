import { Weapon, ATTACHMENTS, AttachmentSlot, WeaponNerfBuffAdjustment } from '../data/weapons';
import {
  ARMOR_PROTECTION_TIERS,
  HELMET_PROTECTION_TIERS,
  ProtectionLevel,
  ProtectionTier,
  calculateTTKMetrics,
} from '../config/protectionConfig';

export type StanceType = 'standing' | 'crouch' | 'prone';
export type FiringMode = 'full_auto' | 'burst' | 'single';

/** Armor tier definitions for TTK calculations */
export type ArmorTier = ProtectionTier;

export const ARMOR_TIERS: readonly ArmorTier[] = ARMOR_PROTECTION_TIERS;
export const HELMET_TIERS: readonly ProtectionTier[] = HELMET_PROTECTION_TIERS;

export interface TTKResult {
  armorLabel: string;
  helmetLabel: string;
  armorLevel: ProtectionLevel;
  chestDamagePerShot: number;
  headDamagePerShot: number;
  shotsToKillChest: number;
  shotsToKillHead: number;
  ttkChestMs: number;
  ttkHeadMs: number;
}

export interface RecoilAnalysis {
  effectiveVerticalRecoil: number;
  effectiveHorizontalRecoil: number;
  stabilityScore: number;
  spreadIndex: number;
  recoilPath: { x: number; y: number; shot: number }[];
  bulletGroupingRadius: number;
  overallRating: 'LASER BEAM' | 'EXCELLENT' | 'MODERATE' | 'HIGH KICK' | 'EXTREME KICK';
  recoilReductionPercent: number;
  effectiveDamage: number;
  effectiveFireRateRps: number;
  effectiveAdsTimeMs: number;
  effectiveMagCapacity: number;
  effectiveReloadTimeMs: number;
  effectiveRecoveryRate: number;
  ttk: TTKResult[];
}

export interface BallisticsPoint {
  distanceM: number;
  flightTimeSec: number;
  dropCm: number;
  leadMeters: number;
}

/** Calculates long-range ballistics (flight time, gravity drop, running target lead at 6.3 m/s) */
export function calculateBallisticsTable(bulletSpeed: number): BallisticsPoint[] {
  const speed = Math.max(200, bulletSpeed);
  const g = 9.81;
  const sprintSpeed = 6.3; // m/s average PUBG sprint speed
  return [100, 200, 300, 400].map((distanceM) => {
    const t = distanceM / speed;
    const dropCm = Math.round(0.5 * g * t * t * 100);
    const leadMeters = Math.round(sprintSpeed * t * 10) / 10;
    return {
      distanceM,
      flightTimeSec: Math.round(t * 100) / 100,
      dropCm,
      leadMeters,
    };
  });
}

/** Stance multipliers for vertical recoil (PUBG Mobile approximations) */
const STANCE_MULT: Record<StanceType, number> = {
  standing: 1.0,
  crouch:   0.72,
  prone:    0.42,
};

/** Firing mode multipliers for recoil climb */
const FIRING_MODE_MULT: Record<FiringMode, number> = {
  full_auto: 1.0,
  burst:     0.78,
  single:    0.48,
};

const SCOPE_VISUAL_MULT: Record<string, number> = {
  red_dot:    0.96,
  holo_sight: 0.98,
  scope_2x:   1.02,
  scope_3x:   1.06,
  scope_4x:   1.12,
  scope_6x:   1.15,
  scope_8x:   1.22,
};

/**
 * Calculates physics-based recoil simulation with:
 *  - Live (Firestore-synced) attachmentsMap
 *  - Stance modifier (standing / crouch / prone)
 *  - Firing mode modifier (full_auto / burst / single)
 *  - Effective mag capacity, reload time & recoil recovery
 *  - TTK against all 4 armor tiers (chest + head)
 *  - Deterministic jitter (no re-randomize on every render)
 */
export function calculateRecoilSimulation(
  weapon: Weapon,
  selectedAttachments: Partial<Record<AttachmentSlot, string>>,
  nerfBuffAdjustment?: WeaponNerfBuffAdjustment,
  stance: StanceType = 'standing',
  attachmentsMap?: Record<string, import('../data/weapons').Attachment>,
  firingMode: FiringMode = 'full_auto',
): RecoilAnalysis {
  const attMap = attachmentsMap ?? ATTACHMENTS;

  let vertReduction = 0;
  let horizReduction = 0;
  let spreadReduction = 0;
  let adsBonus = 0;
  let capacityBonus = 0;
  let reloadTimeReduction = 0;
  let recoveryBonus = 0;

  // Aggregate attachment buffs from the live attachmentsMap (Firestore-synced)
  Object.values(selectedAttachments).forEach((attId) => {
    if (!attId) return;
    const att = attMap[attId];
    if (!att?.modifiers) return;
    if (att.modifiers.verticalRecoilReduction)   vertReduction        += att.modifiers.verticalRecoilReduction;
    if (att.modifiers.horizontalRecoilReduction) horizReduction       += att.modifiers.horizontalRecoilReduction;
    if (att.modifiers.spreadReduction)           spreadReduction      += att.modifiers.spreadReduction;
    if (att.modifiers.adsSpeedBonus)             adsBonus             += att.modifiers.adsSpeedBonus;
    if (att.modifiers.capacityBonus)             capacityBonus        += att.modifiers.capacityBonus;
    if (att.modifiers.reloadTimeReduction)       reloadTimeReduction  += att.modifiers.reloadTimeReduction;
    if (att.modifiers.recoilRecoveryBonus)       recoveryBonus        += att.modifiers.recoilRecoveryBonus;
  });

  const nerfBuff = nerfBuffAdjustment ?? {
    damageDelta: 0, fireRatePercent: 0, recoilPercent: 0, adsSpeedPercent: 0,
  };

  const effectiveDamage = Math.max(5, weapon.stats.damage + nerfBuff.damageDelta);

  // Stance + firing mode + scope + nerf/buff combined recoil multiplier
  const scopeId = selectedAttachments.scope;
  const scopeVisualMult = scopeId ? (SCOPE_VISUAL_MULT[scopeId] ?? 1.0) : 1.0;
  const recoilMultiplier =
    (1 + nerfBuff.recoilPercent / 100) *
    STANCE_MULT[stance] *
    FIRING_MODE_MULT[firingMode] *
    scopeVisualMult;

  const baseVert  = weapon.stats.verticalRecoilBase;
  const baseHoriz = weapon.stats.horizontalRecoilBase;

  const effectiveVert   = Math.max(8, Math.round(baseVert  * (1 - vertReduction)  * recoilMultiplier));
  const effectiveHoriz  = Math.max(6, Math.round(baseHoriz * (1 - horizReduction) * recoilMultiplier));
  const effectiveSpread = Math.max(5, Math.round(weapon.stats.spreadBase * (1 - spreadReduction) * recoilMultiplier));

  // Fire rate
  const baseRps = 1 / weapon.stats.fireRate;
  const effectiveFireRateRps = Math.max(
    1,
    Math.round((baseRps * (1 + nerfBuff.fireRatePercent / 100)) * 10) / 10,
  );

  // ADS speed
  const baseAdsMs = weapon.stats.adsSpeedBase ?? 240;
  const effectiveAdsTimeMs = Math.max(
    80,
    Math.round(baseAdsMs * (1 - adsBonus) * (1 - nerfBuff.adsSpeedPercent / 100)),
  );

  // Mag, reload & recovery
  const effectiveMagCapacity   = weapon.stats.magCapacity + capacityBonus;
  const effectiveReloadTimeMs  = Math.round(weapon.stats.reloadTime * (1 - reloadTimeReduction) * 1000);
  const effectiveRecoveryRate  = Math.round(weapon.stats.recoilRecovery * (1 + recoveryBonus));

  // ----- TTK Calculations (chest uses Armor tiers, head uses Helmet tiers) -----
  const ttk: TTKResult[] = ARMOR_PROTECTION_TIERS.map((armorTier) => {
    const chest = calculateTTKMetrics(effectiveDamage, effectiveFireRateRps, 'chest', armorTier.level);
    const head  = calculateTTKMetrics(effectiveDamage, effectiveFireRateRps, 'head', armorTier.level);
    return {
      armorLabel: armorTier.label,
      helmetLabel: head.tier.label,
      armorLevel: armorTier.level,
      chestDamagePerShot: chest.effectiveHitDamage,
      headDamagePerShot: head.effectiveHitDamage,
      shotsToKillChest: chest.shotsToKill,
      shotsToKillHead:  head.shotsToKill,
      ttkChestMs: chest.ttkMs,
      ttkHeadMs:  head.ttkMs,
    };
  });

  // ----- Deterministic recoil path (no Math.random re-randomize on render) -----
  const idHash = weapon.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const path: { x: number; y: number; shot: number }[] = [];
  let cx = 150;
  let cy = 250;
  const vertStep    = effectiveVert  / 22;
  const horizWobble = effectiveHoriz / 35;

  path.push({ x: cx, y: cy, shot: 1 });

  for (let i = 2; i <= 25; i++) {
    const acceleration = i > 5 ? 1.15 : 0.85;
    const dy = vertStep * acceleration * (1 + Math.sin(i * 0.4) * 0.15);
    const drift = Math.sin(i * 0.85) * horizWobble;
    // Deterministic "jitter" seeded from weapon id + shot index
    const seed   = (Math.sin(idHash * i * 9301 + 49297) * 0.5 + 0.5); // 0–1
    const jitter = (seed - 0.5) * (effectiveSpread / 6);

    cy -= dy * 3.8;
    cx += (drift + jitter) * 4.2;

    path.push({ x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10, shot: i });
  }

  // ----- Stability score -----
  const totalBase      = baseVert + baseHoriz;
  const totalEffective = effectiveVert + effectiveHoriz;
  const reductionPercent = totalBase > 0
    ? Math.round(((totalBase - totalEffective) / totalBase) * 100)
    : 0;
  const rawScore     = 100 - (effectiveVert * 0.58 + effectiveHoriz * 0.42);
  const stabilityScore = Math.min(99, Math.max(15, Math.round(rawScore)));

  let overallRating: RecoilAnalysis['overallRating'] = 'MODERATE';
  if (stabilityScore >= 80)      overallRating = 'LASER BEAM';
  else if (stabilityScore >= 68) overallRating = 'EXCELLENT';
  else if (stabilityScore >= 52) overallRating = 'MODERATE';
  else if (stabilityScore >= 38) overallRating = 'HIGH KICK';
  else                           overallRating = 'EXTREME KICK';

  const bulletGroupingRadius = Math.round(
    (effectiveVert * 0.45 + effectiveHoriz * 0.55 + effectiveSpread * 0.8) / 3,
  );

  return {
    effectiveVerticalRecoil:   effectiveVert,
    effectiveHorizontalRecoil: effectiveHoriz,
    stabilityScore,
    spreadIndex:               effectiveSpread,
    recoilPath:                path,
    bulletGroupingRadius,
    overallRating,
    recoilReductionPercent:    reductionPercent,
    effectiveDamage,
    effectiveFireRateRps,
    effectiveAdsTimeMs,
    effectiveMagCapacity,
    effectiveReloadTimeMs,
    effectiveRecoveryRate,
    ttk,
  };
}
