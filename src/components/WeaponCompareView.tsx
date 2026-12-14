/**
 * WeaponCompareView.tsx
 * Side-by-side weapon comparison showing damage, fire rate, stability,
 * TTK (chest, no armor), ADS speed, and bullet velocity.
 */
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
} from 'react-native';
import { GitCompare, ChevronDown, ChevronUp, Zap } from 'lucide-react-native';
import { Weapon, WeaponNerfBuffAdjustment, AttachmentSlot, Attachment } from '../data/weapons';
import { calculateRecoilSimulation } from '../utils/recoilEngine';
import { colors } from '../theme';

interface Props {
  weapons: Weapon[];
  currentWeapon: Weapon;
  currentAttachments: Partial<Record<AttachmentSlot, string>>;
  nerfBuffMap: Record<string, WeaponNerfBuffAdjustment>;
  attachmentsMap: Record<string, Attachment>;
}

interface StatRow {
  label: string;
  aVal: number;
  bVal: number;
  unit?: string;
  higherIsBetter: boolean;
}

const StatBar: React.FC<{
  label: string;
  aVal: number;
  bVal: number;
  unit?: string;
  aIsWinner: boolean;
  bIsWinner: boolean;
}> = ({ label, aVal, bVal, unit = '', aIsWinner, bIsWinner }) => {
  const max = Math.max(aVal, bVal) || 1;
  const aPct = Math.max(4, Math.min(100, Math.round((aVal / max) * 100)));
  const bPct = Math.max(4, Math.min(100, Math.round((bVal / max) * 100)));

  return (
    <View style={barStyles.wrapper}>
      {/* Row 1: Values & Centered Label (cannot overlap) */}
      <View style={barStyles.headerRow}>
        <Text
          style={[barStyles.valLeft, { color: aIsWinner ? '#10B981' : '#38BDF8' }]}
          numberOfLines={1}
        >
          {aVal}{unit}
        </Text>
        <Text style={barStyles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text
          style={[barStyles.valRight, { color: bIsWinner ? '#10B981' : '#F87171' }]}
          numberOfLines={1}
        >
          {bVal}{unit}
        </Text>
      </View>

      {/* Row 2: Mirrored Progress Tracks */}
      <View style={barStyles.tracksRow}>
        <View style={[barStyles.track, barStyles.trackLeft]}>
          <View
            style={[
              barStyles.bar,
              {
                width: `${aPct}%`,
                backgroundColor: aIsWinner ? '#10B981' : '#38BDF8',
              },
            ]}
          />
        </View>
        <View style={[barStyles.track, barStyles.trackRight]}>
          <View
            style={[
              barStyles.bar,
              {
                width: `${bPct}%`,
                backgroundColor: bIsWinner ? '#10B981' : '#F87171',
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
};

const barStyles = StyleSheet.create({
  wrapper: {
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 6,
  },
  valLeft: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'left',
  },
  label: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    textAlign: 'center',
    flexShrink: 0,
  },
  valRight: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'right',
  },
  tracksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  track: {
    flex: 1,
    height: 6,
    backgroundColor: colors.bg,
    borderRadius: 3,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  trackLeft: {
    justifyContent: 'flex-end',
  },
  trackRight: {
    justifyContent: 'flex-start',
  },
  bar: {
    height: '100%',
    borderRadius: 3,
  },
});

export const WeaponCompareView: React.FC<Props> = ({
  weapons,
  currentWeapon,
  currentAttachments,
  nerfBuffMap,
  attachmentsMap,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [compareWeaponId, setCompareWeaponId] = useState<string>(
    weapons.find((w) => w.id !== currentWeapon.id)?.id ?? '',
  );

  const compareWeapon = useMemo(() => {
    const found = weapons.find((w) => w.id === compareWeaponId && w.id !== currentWeapon.id);
    return found ?? weapons.find((w) => w.id !== currentWeapon.id);
  }, [weapons, compareWeaponId, currentWeapon.id]);

  const analysisA = useMemo(
    () =>
      calculateRecoilSimulation(
        currentWeapon,
        currentAttachments,
        nerfBuffMap[currentWeapon.id],
        'standing',
        attachmentsMap,
      ),
    [currentWeapon, currentAttachments, nerfBuffMap, attachmentsMap],
  );

  const analysisB = useMemo(
    () =>
      compareWeapon
        ? calculateRecoilSimulation(
            compareWeapon,
            compareWeapon.recommendedLoadouts[0]?.attachments ?? {},
            nerfBuffMap[compareWeapon.id],
            'standing',
            attachmentsMap,
          )
        : null,
    [compareWeapon, nerfBuffMap, attachmentsMap],
  );

  if (!compareWeapon || !analysisB) {
    return null;
  }

  const stats: StatRow[] = [
    { label: 'DAMAGE',      aVal: analysisA.effectiveDamage,         bVal: analysisB.effectiveDamage,                         higherIsBetter: true },
    { label: 'FIRE RATE',   aVal: analysisA.effectiveFireRateRps,    bVal: analysisB.effectiveFireRateRps,    unit: ' rps',  higherIsBetter: true },
    { label: 'STABILITY',   aVal: analysisA.stabilityScore,          bVal: analysisB.stabilityScore,          unit: '%',     higherIsBetter: true },
    { label: 'ADS SPEED',   aVal: analysisA.effectiveAdsTimeMs,      bVal: analysisB.effectiveAdsTimeMs,      unit: 'ms',    higherIsBetter: false },
    { label: 'TTK (CHEST)', aVal: analysisA.ttk[0]?.ttkChestMs ?? 0, bVal: analysisB.ttk[0]?.ttkChestMs ?? 0, unit: 'ms',    higherIsBetter: false },
    { label: 'MAGAZINE',    aVal: analysisA.effectiveMagCapacity,    bVal: analysisB.effectiveMagCapacity,    unit: 'r',     higherIsBetter: true },
    { label: 'VELOCITY',    aVal: currentWeapon.stats.bulletSpeed,   bVal: compareWeapon.stats.bulletSpeed,   unit: ' m/s',  higherIsBetter: true },
  ];

  return (
    <View style={styles.container}>
      {/* Header toggle */}
      <TouchableOpacity
        style={styles.header}
        onPress={() => setExpanded((p) => !p)}
        activeOpacity={0.8}
      >
        <GitCompare size={15} color={colors.amber} />
        <Text style={styles.title}>WEAPON COMPARISON LAB</Text>
        {expanded ? (
          <ChevronUp size={16} color={colors.textMuted} />
        ) : (
          <ChevronDown size={16} color={colors.textMuted} />
        )}
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          {/* Symmetrical Side-by-Side Weapon Cards */}
          <View style={styles.selectorRow}>
            <View style={styles.weaponCard}>
              <Text style={styles.cardSlotTag}>ACTIVE BUILD</Text>
              <Image
                source={{ uri: currentWeapon.showcaseImage ?? currentWeapon.image }}
                style={styles.weaponImg}
                resizeMode="contain"
              />
              <Text style={styles.weaponName} numberOfLines={1}>
                {currentWeapon.name}
              </Text>
              <View style={styles.tierBadge}>
                <Zap size={9} color="#0F172A" />
                <Text style={styles.tierText}>TIER {currentWeapon.tier}</Text>
              </View>
            </View>

            <View style={styles.vsBadge}>
              <Text style={styles.vsText}>VS</Text>
            </View>

            <View style={styles.weaponCard}>
              <Text style={styles.cardSlotTag}>CHALLENGER</Text>
              <Image
                source={{ uri: compareWeapon.showcaseImage ?? compareWeapon.image }}
                style={styles.weaponImg}
                resizeMode="contain"
              />
              <Text style={styles.weaponName} numberOfLines={1}>
                {compareWeapon.name}
              </Text>
              <View style={styles.tierBadge}>
                <Zap size={9} color="#0F172A" />
                <Text style={styles.tierText}>TIER {compareWeapon.tier}</Text>
              </View>
            </View>
          </View>

          {/* Full-width Opponent Weapon Picker (contained cleanly inside card) */}
          <View style={styles.pickerSection}>
            <Text style={styles.pickerLabel}>SELECT CHALLENGER WEAPON</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pickerScroll}
            >
              {weapons
                .filter((w) => w.id !== currentWeapon.id)
                .map((w) => {
                  const isSelected = compareWeapon.id === w.id;
                  return (
                    <TouchableOpacity
                      key={w.id}
                      style={[styles.pickerChip, isSelected && styles.pickerChipActive]}
                      onPress={() => setCompareWeaponId(w.id)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.pickerChipText, isSelected && styles.pickerChipTextActive]}>
                        {w.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
            </ScrollView>
          </View>

          {/* Stat Comparison Bars */}
          <View style={styles.bars}>
            {stats.map((s) => {
              const aWins = s.higherIsBetter ? s.aVal >= s.bVal : s.aVal <= s.bVal;
              const bWins = s.higherIsBetter ? s.bVal >= s.aVal : s.bVal <= s.aVal;
              return (
                <StatBar
                  key={s.label}
                  label={s.label}
                  aVal={s.aVal}
                  bVal={s.bVal}
                  unit={s.unit}
                  aIsWinner={aWins}
                  bIsWinner={bWins}
                />
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginTop: 12,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: colors.amber,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
    flex: 1,
  },
  body: {
    marginTop: 12,
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  weaponCard: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  cardSlotTag: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  weaponImg: {
    width: '100%',
    height: 44,
  },
  weaponName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 4,
  },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.amber,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 5,
  },
  tierText: {
    color: '#0F172A',
    fontSize: 9,
    fontWeight: '900',
  },
  vsBadge: {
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
  pickerSection: {
    marginBottom: 14,
  },
  pickerLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  pickerScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 4,
  },
  pickerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  pickerChipActive: {
    borderColor: colors.amber,
    backgroundColor: `${colors.amber}22`,
  },
  pickerChipText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  pickerChipTextActive: {
    color: colors.amber,
    fontWeight: '800',
  },
  bars: {
    marginTop: 2,
  },
});
