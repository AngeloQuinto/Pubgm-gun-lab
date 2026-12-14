/**
 * SavedLoadoutCompareModal.tsx
 * Side-by-side comparison of 2 saved loadouts (same weapon or different weapons).
 * Reuses calculateRecoilSimulation and calculateTTKMetrics with shared target
 * conditions (hit zone, armor/helmet level, distance, stance, firing mode).
 */
import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
} from 'react-native';
import Svg, { Path, Circle, Line } from 'react-native-svg';
import {
  X,
  GitCompare,
  Shield,
  HardHat,
  HeartPulse,
  Skull,
  Ruler,
  Crosshair,
  Target,
  Award,
} from 'lucide-react-native';
import {
  Weapon,
  Attachment,
  AttachmentSlot,
  WeaponNerfBuffAdjustment,
} from '../data/weapons';
import { SavedLoadout } from '../utils/userDataService';
import {
  calculateRecoilSimulation,
  StanceType,
  FiringMode,
} from '../utils/recoilEngine';
import {
  ARMOR_PROTECTION_TIERS,
  HELMET_PROTECTION_TIERS,
  TARGET_DISTANCES,
  HitZone,
  ProtectionLevel,
  calculateTTKMetrics,
} from '../config/protectionConfig';
import { colors } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

interface Props {
  visible: boolean;
  loadoutA: SavedLoadout | null;
  loadoutB: SavedLoadout | null;
  weaponsList: Weapon[];
  nerfBuffMap: Record<string, WeaponNerfBuffAdjustment>;
  attachmentsMap: Record<string, Attachment>;
  initialStance: StanceType;
  initialFiringMode: FiringMode;
  onClose: () => void;
}

const STANCE_OPTIONS: { key: StanceType; label: string }[] = [
  { key: 'standing', label: 'Standing' },
  { key: 'crouch', label: 'Crouch' },
  { key: 'prone', label: 'Prone' },
];

const FIRE_MODE_OPTIONS: { key: FiringMode; label: string }[] = [
  { key: 'full_auto', label: 'Full-Auto' },
  { key: 'burst', label: 'Burst' },
  { key: 'single', label: 'Single' },
];

const ATTACHMENT_SLOT_ORDER: AttachmentSlot[] = [
  'muzzle',
  'grip',
  'magazine',
  'stock',
  'scope',
];

function buildSvgPolyline(path: { x: number; y: number }[]): string {
  if (path.length === 0) return '';
  return path
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
}

interface CompareRowProps {
  label: string;
  sublabel?: string;
  aVal: number;
  bVal: number;
  aDisplay: string;
  bDisplay: string;
  aSub?: string;
  bSub?: string;
  higherIsBetter: boolean;
}

const CompareStatRow: React.FC<CompareRowProps> = ({
  label,
  sublabel,
  aVal,
  bVal,
  aDisplay,
  bDisplay,
  aSub,
  bSub,
  higherIsBetter,
}) => {
  const isTie = aVal === bVal;
  const aWins = !isTie && (higherIsBetter ? aVal > bVal : aVal < bVal);
  const bWins = !isTie && (higherIsBetter ? bVal > aVal : bVal < aVal);

  return (
    <View style={rowStyles.row}>
      {/* Left (Loadout A) */}
      <View
        style={[
          rowStyles.cell,
          rowStyles.cellLeft,
          aWins && rowStyles.cellWinner,
        ]}
      >
        <View style={rowStyles.valLine}>
          <Text
            style={[
              rowStyles.value,
              aWins ? rowStyles.valueWinner : rowStyles.valueDefault,
            ]}
            numberOfLines={1}
          >
            {aDisplay}
          </Text>
          {aWins && (
            <View style={rowStyles.winPill}>
              <Text style={rowStyles.winPillText}>BEST</Text>
            </View>
          )}
        </View>
        {aSub ? (
          <Text style={rowStyles.valSub} numberOfLines={1}>
            {aSub}
          </Text>
        ) : null}
      </View>

      {/* Center Label */}
      <View style={rowStyles.center}>
        <Text style={rowStyles.label} numberOfLines={2}>
          {label}
        </Text>
        {sublabel ? (
          <Text style={rowStyles.sublabel} numberOfLines={1}>
            {sublabel}
          </Text>
        ) : null}
      </View>

      {/* Right (Loadout B) */}
      <View
        style={[
          rowStyles.cell,
          rowStyles.cellRight,
          bWins && rowStyles.cellWinner,
        ]}
      >
        <View style={[rowStyles.valLine, rowStyles.valLineRight]}>
          {bWins && (
            <View style={rowStyles.winPill}>
              <Text style={rowStyles.winPillText}>BEST</Text>
            </View>
          )}
          <Text
            style={[
              rowStyles.value,
              bWins ? rowStyles.valueWinner : rowStyles.valueDefault,
            ]}
            numberOfLines={1}
          >
            {bDisplay}
          </Text>
        </View>
        {bSub ? (
          <Text style={[rowStyles.valSub, { textAlign: 'right' }]} numberOfLines={1}>
            {bSub}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 6,
    marginBottom: 8,
  },
  cell: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  cellLeft: {
    alignItems: 'flex-start',
  },
  cellRight: {
    alignItems: 'flex-end',
  },
  cellWinner: {
    borderColor: `${colors.success}88`,
    backgroundColor: `${colors.success}16`,
  },
  valLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  valLineRight: {
    justifyContent: 'flex-end',
  },
  value: {
    fontSize: 14,
    fontWeight: '900',
  },
  valueDefault: {
    color: colors.text,
  },
  valueWinner: {
    color: colors.success,
  },
  valSub: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '600',
    marginTop: 2,
  },
  winPill: {
    backgroundColor: `${colors.success}28`,
    borderWidth: 1,
    borderColor: `${colors.success}70`,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  winPillText: {
    color: colors.success,
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  center: {
    width: 88,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  label: {
    color: colors.textMuted,
    fontSize: 9.5,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  sublabel: {
    color: '#64748B',
    fontSize: 8,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 1,
  },
});

const MiniRecoilPlot: React.FC<{
  path: { x: number; y: number; shot: number }[];
  accentColor: string;
  rating: string;
  reductionPct: number;
}> = ({ path, accentColor, rating, reductionPct }) => {
  const pathD = useMemo(() => buildSvgPolyline(path), [path]);
  const lastPt = path[path.length - 1];

  return (
    <View style={plotStyles.box}>
      <Svg width="100%" height={92} viewBox="60 15 180 250">
        <Line x1="150" y1="20" x2="150" y2="260" stroke="#1E293B" strokeWidth="1.5" />
        <Line x1="70" y1="250" x2="230" y2="250" stroke="#1E293B" strokeWidth="1.5" />
        {pathD ? (
          <Path
            d={pathD}
            fill="none"
            stroke={accentColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {path.map((pt, idx) => (
          <Circle
            key={pt.shot}
            cx={pt.x}
            cy={pt.y}
            r={idx === 0 || idx === path.length - 1 ? 4.5 : 2.2}
            fill={idx === 0 ? '#F8FAFC' : accentColor}
            opacity={idx === 0 || idx === path.length - 1 ? 1 : 0.75}
          />
        ))}
        {lastPt ? (
          <Circle
            cx={lastPt.x}
            cy={lastPt.y}
            r={8}
            fill="none"
            stroke={accentColor}
            strokeWidth="1.5"
            opacity={0.45}
          />
        ) : null}
      </Svg>
      <Text style={[plotStyles.rating, { color: accentColor }]} numberOfLines={1}>
        {rating}
      </Text>
      <Text style={plotStyles.sub} numberOfLines={1}>
        {reductionPct >= 0 ? `-${reductionPct}% kick` : `+${Math.abs(reductionPct)}% kick`}
      </Text>
    </View>
  );
};

const plotStyles = StyleSheet.create({
  box: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    alignItems: 'center',
  },
  rating: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 4,
  },
  sub: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
    marginTop: 1,
  },
});

export const SavedLoadoutCompareModal: React.FC<Props> = ({
  visible,
  loadoutA,
  loadoutB,
  weaponsList,
  nerfBuffMap,
  attachmentsMap,
  initialStance,
  initialFiringMode,
  onClose,
}) => {
  const { isWide } = useResponsiveLayout();
  const [hitZone, setHitZone] = useState<HitZone>('chest');
  const [armorLevel, setArmorLevel] = useState<ProtectionLevel>(2);
  const [helmetLevel, setHelmetLevel] = useState<ProtectionLevel>(2);
  const [distanceM, setDistanceM] = useState<number>(50);
  const [stanceOverride, setStanceOverride] = useState<StanceType | null>(null);
  const [firingModeOverride, setFiringModeOverride] = useState<FiringMode | null>(null);

  const stance = stanceOverride ?? initialStance;
  const firingMode = firingModeOverride ?? initialFiringMode;

  const handleClose = () => {
    setStanceOverride(null);
    setFiringModeOverride(null);
    onClose();
  };

  const weaponA = useMemo(
    () => (loadoutA ? weaponsList.find((w) => w.id === loadoutA.weaponId) ?? null : null),
    [loadoutA, weaponsList],
  );
  const weaponB = useMemo(
    () => (loadoutB ? weaponsList.find((w) => w.id === loadoutB.weaponId) ?? null : null),
    [loadoutB, weaponsList],
  );

  const analysisA = useMemo(
    () =>
      weaponA && loadoutA
        ? calculateRecoilSimulation(
            weaponA,
            loadoutA.attachments,
            nerfBuffMap[weaponA.id],
            stance,
            attachmentsMap,
            firingMode,
          )
        : null,
    [weaponA, loadoutA, nerfBuffMap, stance, attachmentsMap, firingMode],
  );

  const analysisB = useMemo(
    () =>
      weaponB && loadoutB
        ? calculateRecoilSimulation(
            weaponB,
            loadoutB.attachments,
            nerfBuffMap[weaponB.id],
            stance,
            attachmentsMap,
            firingMode,
          )
        : null,
    [weaponB, loadoutB, nerfBuffMap, stance, attachmentsMap, firingMode],
  );

  const isChest = hitZone === 'chest';
  const activeProtectionLevel = isChest ? armorLevel : helmetLevel;
  const activeTiers = isChest ? ARMOR_PROTECTION_TIERS : HELMET_PROTECTION_TIERS;
  const setActiveProtectionLevel = isChest ? setArmorLevel : setHelmetLevel;
  const ProtectionIcon = isChest ? Shield : HardHat;

  const ttkA = useMemo(() => {
    if (!analysisA || !weaponA) return null;
    return calculateTTKMetrics(
      analysisA.effectiveDamage,
      analysisA.effectiveFireRateRps,
      hitZone,
      activeProtectionLevel,
      {
        distanceM,
        effectiveRange: weaponA.stats.effectiveRange,
        bulletSpeed: weaponA.stats.bulletSpeed,
      },
    );
  }, [analysisA, weaponA, hitZone, activeProtectionLevel, distanceM]);

  const ttkB = useMemo(() => {
    if (!analysisB || !weaponB) return null;
    return calculateTTKMetrics(
      analysisB.effectiveDamage,
      analysisB.effectiveFireRateRps,
      hitZone,
      activeProtectionLevel,
      {
        distanceM,
        effectiveRange: weaponB.stats.effectiveRange,
        bulletSpeed: weaponB.stats.bulletSpeed,
      },
    );
  }, [analysisB, weaponB, hitZone, activeProtectionLevel, distanceM]);

  const canRender = visible && loadoutA && loadoutB && weaponA && weaponB && analysisA && analysisB && ttkA && ttkB;

  const summaryScore = useMemo(() => {
    if (!analysisA || !analysisB || !ttkA || !ttkB) return { aWins: 0, bWins: 0 };
    const checks: [number, number, boolean][] = [
      [analysisA.effectiveVerticalRecoil, analysisB.effectiveVerticalRecoil, false],
      [analysisA.effectiveHorizontalRecoil, analysisB.effectiveHorizontalRecoil, false],
      [analysisA.stabilityScore, analysisB.stabilityScore, true],
      [ttkA.ttkMs, ttkB.ttkMs, false],
      [ttkA.shotsToKill, ttkB.shotsToKill, false],
    ];
    let aWins = 0;
    let bWins = 0;
    checks.forEach(([a, b, higherIsBetter]) => {
      if (a === b) return;
      if (higherIsBetter ? a > b : a < b) aWins += 1;
      else bWins += 1;
    });
    return { aWins, bWins };
  }, [analysisA, analysisB, ttkA, ttkB]);

  const renderAttachmentList = (loadout: SavedLoadout) => {
    const names = ATTACHMENT_SLOT_ORDER
      .map((slot) => {
        const id = loadout.attachments[slot];
        return id ? attachmentsMap[id]?.name : null;
      })
      .filter((n): n is string => Boolean(n));

    if (names.length === 0) {
      return <Text style={styles.noAttachments}>Stock (no attachments)</Text>;
    }
    return (
      <View style={styles.attTags}>
        {names.map((name) => (
          <View key={name} style={styles.attTag}>
            <Text style={styles.attTagText} numberOfLines={1}>
              {name}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, isWide && styles.sheetWide]}>
          {/* Modal Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <GitCompare size={16} color={colors.amber} />
              <Text style={styles.headerTitle}>LOADOUT COMPARISON</Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleClose}
              activeOpacity={0.8}
            >
              <X size={16} color={colors.text} />
            </TouchableOpacity>
          </View>

          {!canRender ? (
            <View style={styles.fallbackBox}>
              <Text style={styles.fallbackText}>
                Unable to load weapon data for one of the selected loadouts.
              </Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator={false}
            >
              {/* Side-by-Side Loadout Cards */}
              <View style={styles.cardsRow}>
                <View style={[styles.loadoutCard, styles.loadoutCardA]}>
                  <View style={[styles.slotBadge, styles.slotBadgeA]}>
                    <Text style={styles.slotBadgeTextA}>LOADOUT A</Text>
                  </View>
                  <Image
                    source={{ uri: weaponA.showcaseImage ?? weaponA.image }}
                    style={styles.weaponImg}
                    resizeMode="contain"
                  />
                  <Text style={styles.loadoutName} numberOfLines={1}>
                    {loadoutA.name}
                  </Text>
                  <Text style={styles.weaponSub} numberOfLines={1}>
                    {weaponA.name} • {weaponA.ammo}
                  </Text>
                  {renderAttachmentList(loadoutA)}
                </View>

                <View style={styles.vsBadge}>
                  <Text style={styles.vsText}>VS</Text>
                </View>

                <View style={[styles.loadoutCard, styles.loadoutCardB]}>
                  <View style={[styles.slotBadge, styles.slotBadgeB]}>
                    <Text style={styles.slotBadgeTextB}>LOADOUT B</Text>
                  </View>
                  <Image
                    source={{ uri: weaponB.showcaseImage ?? weaponB.image }}
                    style={styles.weaponImg}
                    resizeMode="contain"
                  />
                  <Text style={styles.loadoutName} numberOfLines={1}>
                    {loadoutB.name}
                  </Text>
                  <Text style={styles.weaponSub} numberOfLines={1}>
                    {weaponB.name} • {weaponB.ammo}
                  </Text>
                  {renderAttachmentList(loadoutB)}
                </View>
              </View>

              {/* Shared Target Conditions Panel */}
              <View style={styles.conditionsBox}>
                <View style={styles.sectionHeader}>
                  <Target size={13} color={colors.amber} />
                  <Text style={styles.sectionTitle}>SHARED TARGET CONDITIONS</Text>
                </View>

                {/* Hit Zone */}
                <View style={styles.condRow}>
                  <Text style={styles.condLabel}>HIT ZONE</Text>
                  <View style={styles.pills}>
                    {(['chest', 'head'] as const).map((zone) => {
                      const active = hitZone === zone;
                      const ZoneIcon = zone === 'chest' ? HeartPulse : Skull;
                      return (
                        <TouchableOpacity
                          key={zone}
                          style={[styles.pill, active && styles.pillActive]}
                          onPress={() => setHitZone(zone)}
                          activeOpacity={0.75}
                        >
                          <ZoneIcon size={12} color={active ? colors.amber : colors.textMuted} />
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {zone === 'chest' ? 'Chest' : 'Head'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Armor / Helmet */}
                <View style={styles.condRow}>
                  <Text style={styles.condLabel}>{isChest ? 'ARMOR' : 'HELMET'}</Text>
                  <View style={styles.pills}>
                    {activeTiers.map((tier) => {
                      const active = activeProtectionLevel === tier.level;
                      return (
                        <TouchableOpacity
                          key={tier.level}
                          style={[styles.pill, active && styles.pillActive]}
                          onPress={() => setActiveProtectionLevel(tier.level)}
                          activeOpacity={0.75}
                        >
                          <ProtectionIcon
                            size={11}
                            color={active ? colors.amber : colors.textMuted}
                          />
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {tier.shortLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Distance */}
                <View style={styles.condRow}>
                  <Text style={styles.condLabel}>DISTANCE</Text>
                  <View style={styles.pills}>
                    {TARGET_DISTANCES.map((dist) => {
                      const active = distanceM === dist;
                      return (
                        <TouchableOpacity
                          key={dist}
                          style={[styles.pill, active && styles.pillActive]}
                          onPress={() => setDistanceM(dist)}
                          activeOpacity={0.75}
                        >
                          <Ruler size={11} color={active ? colors.amber : colors.textMuted} />
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {dist === 0 ? '0m (CQC)' : `${dist}m`}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Stance */}
                <View style={styles.condRow}>
                  <Text style={styles.condLabel}>STANCE</Text>
                  <View style={styles.pills}>
                    {STANCE_OPTIONS.map((opt) => {
                      const active = stance === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={[styles.pill, active && styles.pillActive]}
                          onPress={() => setStanceOverride(opt.key)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Fire Mode */}
                <View style={[styles.condRow, { marginBottom: 0 }]}>
                  <Text style={styles.condLabel}>FIRE MODE</Text>
                  <View style={styles.pills}>
                    {FIRE_MODE_OPTIONS.map((opt) => {
                      const active = firingMode === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={[styles.pill, active && styles.pillActive]}
                          onPress={() => setFiringModeOverride(opt.key)}
                          activeOpacity={0.75}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* TTK & STK Comparison */}
              <View style={styles.sectionBox}>
                <View style={styles.sectionHeader}>
                  <Target size={13} color={colors.amber} />
                  <Text style={styles.sectionTitle}>
                    TTK & STK ({isChest ? 'CHEST' : 'HEAD'} • {ttkA.tier.shortLabel.toUpperCase()} • {distanceM}m)
                  </Text>
                </View>

                <CompareStatRow
                  label="TTK"
                  sublabel="Lower is better"
                  aVal={ttkA.ttkMs}
                  bVal={ttkB.ttkMs}
                  aDisplay={ttkA.ttkMs === 0 ? 'INSTANT' : `${ttkA.ttkMs} ms`}
                  bDisplay={ttkB.ttkMs === 0 ? 'INSTANT' : `${ttkB.ttkMs} ms`}
                  aSub={
                    distanceM > 0
                      ? `Flight: ${ttkA.flightTimeMs}ms`
                      : `${analysisA.effectiveFireRateRps} rps`
                  }
                  bSub={
                    distanceM > 0
                      ? `Flight: ${ttkB.flightTimeMs}ms`
                      : `${analysisB.effectiveFireRateRps} rps`
                  }
                  higherIsBetter={false}
                />

                <CompareStatRow
                  label="STK"
                  sublabel="Lower is better"
                  aVal={ttkA.shotsToKill}
                  bVal={ttkB.shotsToKill}
                  aDisplay={`${ttkA.shotsToKill} shots`}
                  bDisplay={`${ttkB.shotsToKill} shots`}
                  aSub={`${ttkA.effectiveHitDamage} dmg/hit`}
                  bSub={`${ttkB.effectiveHitDamage} dmg/hit`}
                  higherIsBetter={false}
                />

                <CompareStatRow
                  label="DMG / HIT"
                  sublabel={distanceM > 0 ? 'With falloff' : 'Point-blank'}
                  aVal={ttkA.effectiveHitDamage}
                  bVal={ttkB.effectiveHitDamage}
                  aDisplay={`${ttkA.effectiveHitDamage}`}
                  bDisplay={`${ttkB.effectiveHitDamage}`}
                  aSub={
                    ttkA.distanceDamageMultiplier < 1
                      ? `${Math.round(ttkA.distanceDamageMultiplier * 100)}% range dmg`
                      : '100% range dmg'
                  }
                  bSub={
                    ttkB.distanceDamageMultiplier < 1
                      ? `${Math.round(ttkB.distanceDamageMultiplier * 100)}% range dmg`
                      : '100% range dmg'
                  }
                  higherIsBetter={true}
                />
              </View>

              {/* Recoil Comparison & Pattern Summary */}
              <View style={styles.sectionBox}>
                <View style={styles.sectionHeader}>
                  <Crosshair size={13} color={colors.amber} />
                  <Text style={styles.sectionTitle}>RECOIL & PATTERN SUMMARY</Text>
                </View>

                <View style={styles.plotsRow}>
                  <MiniRecoilPlot
                    path={analysisA.recoilPath}
                    accentColor={colors.amber}
                    rating={analysisA.overallRating}
                    reductionPct={analysisA.recoilReductionPercent}
                  />
                  <MiniRecoilPlot
                    path={analysisB.recoilPath}
                    accentColor={colors.cyan}
                    rating={analysisB.overallRating}
                    reductionPct={analysisB.recoilReductionPercent}
                  />
                </View>

                <CompareStatRow
                  label="VERTICAL RECOIL"
                  sublabel="Lower is better"
                  aVal={analysisA.effectiveVerticalRecoil}
                  bVal={analysisB.effectiveVerticalRecoil}
                  aDisplay={`${analysisA.effectiveVerticalRecoil}`}
                  bDisplay={`${analysisB.effectiveVerticalRecoil}`}
                  higherIsBetter={false}
                />

                <CompareStatRow
                  label="HORIZONTAL RECOIL"
                  sublabel="Lower is better"
                  aVal={analysisA.effectiveHorizontalRecoil}
                  bVal={analysisB.effectiveHorizontalRecoil}
                  aDisplay={`${analysisA.effectiveHorizontalRecoil}`}
                  bDisplay={`${analysisB.effectiveHorizontalRecoil}`}
                  higherIsBetter={false}
                />

                <CompareStatRow
                  label="STABILITY"
                  sublabel="Higher is better"
                  aVal={analysisA.stabilityScore}
                  bVal={analysisB.stabilityScore}
                  aDisplay={`${analysisA.stabilityScore}%`}
                  bDisplay={`${analysisB.stabilityScore}%`}
                  aSub={analysisA.overallRating}
                  bSub={analysisB.overallRating}
                  higherIsBetter={true}
                />

                <CompareStatRow
                  label="GROUPING RADIUS"
                  sublabel="Lower is tighter"
                  aVal={analysisA.bulletGroupingRadius}
                  bVal={analysisB.bulletGroupingRadius}
                  aDisplay={`${analysisA.bulletGroupingRadius}`}
                  bDisplay={`${analysisB.bulletGroupingRadius}`}
                  higherIsBetter={false}
                />
              </View>

              {/* Overall Verdict Banner */}
              <View style={styles.verdictBox}>
                <Award size={15} color={colors.amber} />
                <Text style={styles.verdictText}>
                  {summaryScore.aWins === summaryScore.bWins
                    ? `Even matchup (${summaryScore.aWins}–${summaryScore.bWins} across core recoil, TTK & STK stats)`
                    : summaryScore.aWins > summaryScore.bWins
                    ? `${loadoutA.name} leads ${summaryScore.aWins}–${summaryScore.bWins} across core recoil, TTK & STK stats`
                    : `${loadoutB.name} leads ${summaryScore.bWins}–${summaryScore.aWins} across core recoil, TTK & STK stats`}
                </Text>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  sheet: {
    width: '100%',
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  sheetWide: {
    maxWidth: 720,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: colors.amber,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fallbackBox: {
    padding: 24,
    alignItems: 'center',
  },
  fallbackText: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
  },
  scrollBody: {
    padding: 14,
    paddingBottom: 22,
  },
  cardsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
    marginBottom: 12,
  },
  loadoutCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
  },
  loadoutCardA: {
    borderColor: colors.amberBorder,
  },
  loadoutCardB: {
    borderColor: 'rgba(56, 189, 248, 0.40)',
  },
  slotBadge: {
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginBottom: 6,
  },
  slotBadgeA: {
    backgroundColor: colors.amberTint,
  },
  slotBadgeB: {
    backgroundColor: colors.cyanTint,
  },
  slotBadgeTextA: {
    color: colors.amber,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  slotBadgeTextB: {
    color: colors.cyan,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  weaponImg: {
    width: '100%',
    height: 44,
  },
  loadoutName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
    marginTop: 6,
    textAlign: 'center',
  },
  weaponSub: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },
  noAttachments: {
    color: '#64748B',
    fontSize: 9,
    fontStyle: 'italic',
    marginTop: 6,
  },
  attTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
    marginTop: 6,
  },
  attTag: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
    maxWidth: '100%',
  },
  attTagText: {
    color: colors.textMuted,
    fontSize: 8.5,
    fontWeight: '700',
  },
  vsBadge: {
    alignSelf: 'center',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.amberTint,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  vsText: {
    color: colors.amber,
    fontSize: 10,
    fontWeight: '900',
  },
  conditionsBox: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 12,
  },
  sectionBox: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.amber,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  condRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  condLabel: {
    color: colors.textMuted,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    width: 58,
    paddingTop: 6,
    flexShrink: 0,
  },
  pills: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pillActive: {
    borderColor: colors.amber,
    backgroundColor: colors.amberTint,
  },
  pillText: {
    color: colors.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
  },
  pillTextActive: {
    color: colors.amber,
  },
  plotsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  verdictBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.amberTint,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  verdictText: {
    flex: 1,
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
});
