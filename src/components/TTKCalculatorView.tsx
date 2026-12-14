/**
 * TTKCalculatorView.tsx
 * Shows TTK (Time-to-Kill) & Shots-to-Kill for the selected Hit Zone (Chest / Head)
 * and matching protection tier (Armor for Chest, Helmet for Head),
 * plus a full 4-tier breakdown table and effective mag/reload stats.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import {
  Target,
  Shield,
  HardHat,
  RefreshCw,
  HeartPulse,
  Skull,
} from 'lucide-react-native';
import {
  StandingStanceIcon,
  CrouchStanceIcon,
  ProneStanceIcon,
  type StanceIconProps,
} from './StanceIcons';
import { RecoilAnalysis, StanceType, FiringMode } from '../utils/recoilEngine';
import {
  ARMOR_PROTECTION_TIERS,
  HELMET_PROTECTION_TIERS,
  HitZone,
  ProtectionLevel,
  calculateTTKMetrics,
} from '../config/protectionConfig';
import { colors } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

interface Props {
  analysis: RecoilAnalysis;
  stance: StanceType;
  onChangeStance: (s: StanceType) => void;
  firingMode: FiringMode;
  onChangeFiringMode: (m: FiringMode) => void;
}

const STANCES: { key: StanceType; label: string; Icon: React.FC<StanceIconProps> }[] = [
  { key: 'standing', label: 'Standing', Icon: StandingStanceIcon },
  { key: 'crouch',   label: 'Crouch',   Icon: CrouchStanceIcon },
  { key: 'prone',    label: 'Prone',    Icon: ProneStanceIcon },
];

const FIRING_MODES: { key: FiringMode; label: string }[] = [
  { key: 'full_auto', label: 'Full-Auto' },
  { key: 'burst',     label: 'Burst' },
  { key: 'single',    label: 'Single' },
];

export const TTKCalculatorView: React.FC<Props> = ({
  analysis,
  stance,
  onChangeStance,
  firingMode,
  onChangeFiringMode,
}) => {
  const { isWide } = useResponsiveLayout();
  const [hitZone, setHitZone] = useState<HitZone>('chest');
  const [armorLevel, setArmorLevel] = useState<ProtectionLevel>(0);
  const [helmetLevel, setHelmetLevel] = useState<ProtectionLevel>(0);

  const isChest = hitZone === 'chest';
  const activeProtectionLevel = isChest ? armorLevel : helmetLevel;
  const activeTiers = isChest ? ARMOR_PROTECTION_TIERS : HELMET_PROTECTION_TIERS;
  const setActiveProtectionLevel = isChest ? setArmorLevel : setHelmetLevel;

  const selectedMetrics = calculateTTKMetrics(
    analysis.effectiveDamage,
    analysis.effectiveFireRateRps,
    hitZone,
    activeProtectionLevel,
  );
  const selectedReductionPct = Math.round(selectedMetrics.tier.damageReduction * 100);
  const isSelectedInstant = selectedMetrics.ttkMs === 0;
  const ProtectionIcon = isChest ? Shield : HardHat;

  return (
    <View style={[styles.container, isWide ? styles.containerWide : styles.containerPortrait]}>
      {/* Header */}
      <View style={styles.header}>
        <Target size={16} color={colors.amber} />
        <Text style={styles.title}>TTK & DAMAGE CALCULATOR</Text>
      </View>

      {/* Stance Selector */}
      <View style={styles.row}>
        <Text style={styles.sectionLabel}>STANCE</Text>
        <View style={styles.pills}>
          {STANCES.map(({ key, label, Icon }) => {
            const isActive = stance === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.pill, isActive && styles.pillActive]}
                onPress={() => onChangeStance(key)}
                activeOpacity={0.75}
              >
                <Icon size={17} color={isActive ? colors.amber : colors.textMuted} />
                <Text style={[styles.pillText, isActive && styles.pillTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Firing Mode Selector */}
      <View style={[styles.row, { marginTop: 8 }]}>
        <Text style={styles.sectionLabel}>FIRE MODE</Text>
        <View style={styles.pills}>
          {FIRING_MODES.map((m) => (
            <TouchableOpacity
              key={m.key}
              style={[styles.pill, firingMode === m.key && styles.pillActive]}
              onPress={() => onChangeFiringMode(m.key)}
              activeOpacity={0.75}
            >
              <Text style={[styles.pillText, firingMode === m.key && styles.pillTextActive]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Hit Zone Toggle */}
      <View style={[styles.row, { marginTop: 8 }]}>
        <Text style={styles.sectionLabel}>HIT ZONE</Text>
        <View style={styles.pills}>
          {(['chest', 'head'] as const).map((zone) => {
            const isActive = hitZone === zone;
            const ZoneIcon = zone === 'chest' ? HeartPulse : Skull;
            return (
              <TouchableOpacity
                key={zone}
                style={[styles.pill, isActive && styles.pillActive]}
                onPress={() => setHitZone(zone)}
                activeOpacity={0.75}
              >
                <ZoneIcon size={13} color={isActive ? colors.amber : colors.textMuted} />
                <Text style={[styles.pillText, isActive && styles.pillTextActive]}>
                  {zone === 'chest' ? 'Chest' : 'Head'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Protection Level Selector — Armor for Chest, Helmet for Head */}
      <View style={[styles.row, { marginTop: 8 }]}>
        <Text style={styles.sectionLabel}>{isChest ? 'ARMOR' : 'HELMET'}</Text>
        <View style={styles.pills}>
          {activeTiers.map((tier) => {
            const isActive = activeProtectionLevel === tier.level;
            return (
              <TouchableOpacity
                key={tier.level}
                style={[styles.pill, isActive && styles.pillActive]}
                onPress={() => setActiveProtectionLevel(tier.level)}
                activeOpacity={0.75}
              >
                <ProtectionIcon size={12} color={isActive ? colors.amber : colors.textMuted} />
                <Text style={[styles.pillText, isActive && styles.pillTextActive]}>
                  {tier.shortLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Selected Target TTK / STK Summary */}
      <View style={styles.selectedSummary}>
        <View style={styles.selectedHeader}>
          <ProtectionIcon size={12} color={colors.amber} />
          <Text style={styles.selectedHeaderText}>
            {isChest ? 'CHEST' : 'HEAD'} • {selectedMetrics.tier.label.toUpperCase()}
            {selectedReductionPct > 0 ? ` (-${selectedReductionPct}%)` : ' (0% RED.)'}
          </Text>
        </View>
        <View style={styles.selectedMetricsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{selectedMetrics.effectiveHitDamage}</Text>
            <Text style={styles.statLabel}>DMG/HIT</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, styles.stkText]}>
              {selectedMetrics.shotsToKill}
            </Text>
            <Text style={styles.statLabel}>STK (SHOTS)</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, isSelectedInstant ? styles.instantTtk : styles.ttkText]}>
              {isSelectedInstant ? 'INSTANT' : `${selectedMetrics.ttkMs} ms`}
            </Text>
            <Text style={styles.statLabel}>TTK</Text>
          </View>
        </View>
      </View>

      {/* Base Weapon Stats Row */}
      <View style={styles.statsBand}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{analysis.effectiveDamage}</Text>
          <Text style={styles.statLabel}>BASE DMG</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{analysis.effectiveFireRateRps}</Text>
          <Text style={styles.statLabel}>RPS</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{analysis.effectiveMagCapacity}</Text>
          <Text style={styles.statLabel}>MAG</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{(analysis.effectiveReloadTimeMs / 1000).toFixed(1)}s</Text>
          <Text style={styles.statLabel}>RELOAD</Text>
        </View>
      </View>

      {/* Armor / Helmet Breakdown Table */}
      <View style={styles.table}>
        <View style={styles.tableHeader}>
          <ProtectionIcon size={12} color={colors.textMuted} />
          <Text style={[styles.tableCell, styles.tableHeaderText, { flex: 2 }]}>
            {isChest ? 'ARMOR' : 'HELMET'}
          </Text>
          <Text style={[styles.tableCell, styles.tableHeaderText]}>STK</Text>
          <Text style={[styles.tableCell, styles.tableHeaderText]}>TTK</Text>
        </View>
        {analysis.ttk.map((row) => {
          const tier = activeTiers.find((t) => t.level === row.armorLevel) ?? activeTiers[0];
          const reductionPct = Math.round(tier.damageReduction * 100);
          const stk = isChest ? row.shotsToKillChest : row.shotsToKillHead;
          const ttk = isChest ? row.ttkChestMs       : row.ttkHeadMs;
          const isInstant = ttk === 0;
          const isSelectedRow = row.armorLevel === activeProtectionLevel;
          return (
            <TouchableOpacity
              key={`${hitZone}-${row.armorLevel}`}
              style={[styles.tableRow, isSelectedRow && styles.tableRowActive]}
              onPress={() => setActiveProtectionLevel(row.armorLevel)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.tableCell,
                  { flex: 2, color: isSelectedRow ? colors.amber : colors.text },
                ]}
              >
                {tier.label}{reductionPct > 0 ? ` (-${reductionPct}%)` : ''}
              </Text>
              <Text style={[styles.tableCell, styles.stkText]}>{stk} shots</Text>
              <Text style={[styles.tableCell, isInstant ? styles.instantTtk : styles.ttkText]}>
                {isInstant ? 'INSTANT' : `${ttk} ms`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Reload reminder */}
      <View style={styles.reloadNote}>
        <RefreshCw size={11} color={colors.textMuted} />
        <Text style={styles.reloadNoteText}>
          Full reload: {(analysis.effectiveReloadTimeMs / 1000).toFixed(2)}s •
          Mag: {analysis.effectiveMagCapacity} rds
        </Text>
      </View>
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
  },
  containerPortrait: {
    marginTop: 12,
    marginBottom: 0,
  },
  containerWide: {
    marginTop: 0,
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    color: colors.amber,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 6,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    width: 58,
    paddingTop: 6,
    flexShrink: 0,
  },
  pills: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  pillActive: {
    borderColor: colors.amber,
    backgroundColor: `${colors.amber}22`,
  },
  pillText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  pillTextActive: { color: colors.amber },
  selectedSummary: {
    backgroundColor: `${colors.amber}12`,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: `${colors.amber}55`,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  selectedHeaderText: {
    color: colors.amber,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  selectedMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsBand: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginVertical: 10,
    paddingVertical: 10,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: 16, fontWeight: '900' },
  statLabel: { color: colors.textMuted, fontSize: 8, fontWeight: '700', marginTop: 2 },
  statDivider: { width: 1, backgroundColor: colors.border },
  table: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${colors.amber}18`,
    paddingVertical: 7,
    paddingHorizontal: 10,
    gap: 4,
  },
  tableHeaderText: { color: colors.textMuted, fontSize: 10, fontWeight: '800' },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tableRowActive: {
    backgroundColor: `${colors.amber}18`,
  },
  tableCell: { flex: 1, fontSize: 12, fontWeight: '700' },
  stkText: { color: '#38BDF8' },
  ttkText: { color: '#F59E0B' },
  instantTtk: { color: '#10B981', fontWeight: '900' },
  reloadNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
  },
  reloadNoteText: { color: colors.textMuted, fontSize: 10 },
});
