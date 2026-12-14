/**
 * SavedLoadoutsPanel.tsx
 * Shows an operator's saved custom loadouts; allows applying, renaming, and deleting.
 * Visible in the Armory under the attachment selector for authenticated users.
 */
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { Bookmark, Trash2, Pencil, Check, X, PlusCircle, GitCompare } from 'lucide-react-native';
import {
  AttachmentSlot,
  Weapon,
  Attachment,
  WeaponNerfBuffAdjustment,
} from '../data/weapons';
import {
  SavedLoadout,
  fetchUserLoadouts,
  saveLoadout,
  renameLoadout,
  deleteLoadout,
} from '../utils/userDataService';
import { StanceType, FiringMode } from '../utils/recoilEngine';
import { SavedLoadoutCompareModal } from './SavedLoadoutCompareModal';
import { colors } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

interface Props {
  operatorId: string;
  currentWeapon: Weapon;
  currentAttachments: Partial<Record<AttachmentSlot, string>>;
  onApplyLoadout: (attachments: Partial<Record<AttachmentSlot, string>>) => void;
  weaponsList: Weapon[];
  nerfBuffMap: Record<string, WeaponNerfBuffAdjustment>;
  attachmentsMap: Record<string, Attachment>;
  stance: StanceType;
  firingMode: FiringMode;
}

export const SavedLoadoutsPanel: React.FC<Props> = ({
  operatorId,
  currentWeapon,
  currentAttachments,
  onApplyLoadout,
  weaponsList,
  nerfBuffMap,
  attachmentsMap,
  stance,
  firingMode,
}) => {
  const { isWide } = useResponsiveLayout();
  const [loadouts, setLoadouts] = useState<SavedLoadout[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingName, setSavingName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [compareMode, setCompareMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  const weaponLoadouts = useMemo(
    () => loadouts.filter((l) => l.weaponId === currentWeapon.id),
    [loadouts, currentWeapon.id],
  );

  // In compare mode, show current weapon's loadouts first, then other weapons' loadouts
  const displayedLoadouts = useMemo(() => {
    if (!compareMode) return weaponLoadouts;
    const otherLoadouts = loadouts.filter((l) => l.weaponId !== currentWeapon.id);
    return [...weaponLoadouts, ...otherLoadouts];
  }, [compareMode, weaponLoadouts, loadouts, currentWeapon.id]);

  const weaponNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    weaponsList.forEach((w) => {
      map[w.id] = w.name;
    });
    return map;
  }, [weaponsList]);

  const selectedLoadoutA = useMemo(
    () => (selectedIds[0] ? loadouts.find((l) => l.id === selectedIds[0]) ?? null : null),
    [loadouts, selectedIds],
  );
  const selectedLoadoutB = useMemo(
    () => (selectedIds[1] ? loadouts.find((l) => l.id === selectedIds[1]) ?? null : null),
    [loadouts, selectedIds],
  );

  const toggleCompareMode = () => {
    if (compareMode) {
      setCompareMode(false);
      setSelectedIds([]);
      setShowCompareModal(false);
    } else {
      setRenamingId(null);
      setCompareMode(true);
      setSelectedIds([]);
    }
  };

  const toggleSelectForCompare = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length < 2) {
        return [...prev, id];
      }
      // Replace the second slot when a 3rd loadout is tapped
      return [prev[0], id];
    });
  };

  useEffect(() => {
    let cancelled = false;
    fetchUserLoadouts(operatorId)
      .then((data) => {
        if (!cancelled) {
          setLoadouts(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [operatorId]);

  const handleSave = async () => {
    if (!savingName.trim()) return;
    setIsSaving(true);
    const res = await saveLoadout(operatorId, currentWeapon.id, currentAttachments, savingName);
    setIsSaving(false);
    if (res.success && res.loadout) {
      setLoadouts((prev) => [res.loadout!, ...prev]);
      setSavingName('');
    } else {
      const alert = Platform.OS === 'web'
        ? (t: string, m: string) => window.alert(`${t}: ${m}`)
        : Alert.alert.bind(Alert);
      alert('Save Failed', res.error ?? 'Could not save loadout.');
    }
  };

  const handleRename = async (id: string) => {
    if (!renameText.trim()) { setRenamingId(null); return; }
    const res = await renameLoadout(operatorId, id, renameText.trim());
    if (res.success) {
      setLoadouts((prev) =>
        prev.map((l) => (l.id === id ? { ...l, name: renameText.trim() } : l)),
      );
    }
    setRenamingId(null);
  };

  const handleDelete = (id: string, name: string) => {
    const doDelete = async () => {
      const res = await deleteLoadout(operatorId, id);
      if (res.success) {
        setLoadouts((prev) => prev.filter((l) => l.id !== id));
        setSelectedIds((prev) => prev.filter((item) => item !== id));
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete loadout "${name}"?`)) void doDelete();
    } else {
      Alert.alert('Delete Loadout', `Delete "${name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  return (
    <View style={[styles.container, isWide ? styles.containerWide : styles.containerPortrait]}>
      <View style={styles.header}>
        <Bookmark size={14} color={colors.amber} />
        <Text style={styles.title}>MY SAVED LOADOUTS</Text>
        <Text style={styles.sub} numberOfLines={1}>{currentWeapon.name}</Text>
        <TouchableOpacity
          style={[
            styles.compareToggleBtn,
            compareMode && styles.compareToggleBtnActive,
            loadouts.length < 2 && !compareMode && styles.compareToggleBtnDisabled,
          ]}
          onPress={toggleCompareMode}
          disabled={loadouts.length < 2 && !compareMode}
          activeOpacity={0.8}
        >
          <GitCompare size={12} color={compareMode ? '#0F172A' : colors.cyan} />
          <Text
            style={[
              styles.compareToggleText,
              compareMode && styles.compareToggleTextActive,
            ]}
          >
            {compareMode ? 'CANCEL' : 'COMPARE'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Compare selection bar */}
      {compareMode ? (
        <View style={styles.compareBar}>
          <Text style={styles.compareBarText}>
            Select 2 loadouts ({selectedIds.length}/2)
          </Text>
          <TouchableOpacity
            style={[
              styles.compareLaunchBtn,
              selectedIds.length !== 2 && { opacity: 0.45 },
            ]}
            onPress={() => setShowCompareModal(true)}
            disabled={selectedIds.length !== 2}
            activeOpacity={0.8}
          >
            <GitCompare size={12} color="#0F172A" />
            <Text style={styles.compareLaunchBtnText}>COMPARE NOW</Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* Save current loadout */
        <View style={styles.saveRow}>
          <TextInput
            style={styles.saveInput}
            placeholder="Name this build…"
            placeholderTextColor={colors.textMuted}
            value={savingName}
            onChangeText={setSavingName}
            returnKeyType="done"
            onSubmitEditing={handleSave}
            maxLength={32}
          />
          <TouchableOpacity
            style={[styles.saveBtn, (!savingName.trim() || isSaving) && { opacity: 0.5 }]}
            onPress={handleSave}
            disabled={!savingName.trim() || isSaving}
            activeOpacity={0.8}
          >
            {isSaving
              ? <ActivityIndicator size={14} color="#0F172A" />
              : <PlusCircle size={14} color="#0F172A" />}
            <Text style={styles.saveBtnText}>SAVE</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Loadouts list */}
      {loading ? (
        <ActivityIndicator color={colors.amber} style={{ marginVertical: 10 }} />
      ) : displayedLoadouts.length === 0 ? (
        <Text style={styles.empty}>No saved loadouts for {currentWeapon.name} yet.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}>
          {displayedLoadouts.map((l) => {
            const slotIdx = selectedIds.indexOf(l.id);
            const isSelectedA = slotIdx === 0;
            const isSelectedB = slotIdx === 1;
            const isSelected = slotIdx !== -1;
            const weaponLabel = weaponNameMap[l.weaponId] ?? l.weaponId.toUpperCase();

            if (compareMode) {
              return (
                <TouchableOpacity
                  key={l.id}
                  style={[
                    styles.card,
                    isSelectedA && styles.cardSelectedA,
                    isSelectedB && styles.cardSelectedB,
                  ]}
                  onPress={() => toggleSelectForCompare(l.id)}
                  activeOpacity={0.8}
                >
                  <View style={styles.cardNameRow}>
                    <Text style={styles.cardName} numberOfLines={1}>{l.name}</Text>
                    {isSelected && (
                      <View style={[styles.selectBadge, isSelectedA ? styles.selectBadgeA : styles.selectBadgeB]}>
                        <Text style={styles.selectBadgeText}>{isSelectedA ? 'A' : 'B'}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.cardWeaponTag} numberOfLines={1}>
                    {weaponLabel}
                  </Text>
                  <Text style={styles.cardSub}>
                    {Object.values(l.attachments).filter(Boolean).length} attachments
                  </Text>
                  <View style={[styles.pickHint, isSelected && (isSelectedA ? styles.pickHintA : styles.pickHintB)]}>
                    <Text style={[styles.pickHintText, isSelected && (isSelectedA ? styles.pickHintTextA : styles.pickHintTextB)]}>
                      {isSelected ? `SLOT ${isSelectedA ? 'A' : 'B'} SELECTED` : 'TAP TO SELECT'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }

            return (
              <View key={l.id} style={styles.card}>
                {renamingId === l.id ? (
                  <View style={styles.renameRow}>
                    <TextInput
                      style={styles.renameInput}
                      value={renameText}
                      onChangeText={setRenameText}
                      autoFocus
                      maxLength={32}
                    />
                    <TouchableOpacity onPress={() => handleRename(l.id)} style={styles.iconBtn}>
                      <Check size={14} color="#10B981" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setRenamingId(null)} style={styles.iconBtn}>
                      <X size={14} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.cardNameRow}>
                    <Text style={styles.cardName} numberOfLines={1}>{l.name}</Text>
                    <TouchableOpacity
                      onPress={() => { setRenamingId(l.id); setRenameText(l.name); }}
                      style={styles.iconBtn}
                    >
                      <Pencil size={12} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                )}
                <Text style={styles.cardSub}>
                  {Object.values(l.attachments).filter(Boolean).length} attachments
                </Text>
                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.applyBtn}
                    onPress={() => onApplyLoadout(l.attachments)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.applyBtnText}>APPLY</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => handleDelete(l.id, l.name)}
                    activeOpacity={0.75}
                  >
                    <Trash2 size={13} color="#EF4444" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Side-by-side Loadout Comparison Modal */}
      <SavedLoadoutCompareModal
        visible={showCompareModal}
        loadoutA={selectedLoadoutA}
        loadoutB={selectedLoadoutB}
        weaponsList={weaponsList}
        nerfBuffMap={nerfBuffMap}
        attachmentsMap={attachmentsMap}
        initialStance={stance}
        initialFiringMode={firingMode}
        onClose={() => setShowCompareModal(false)}
      />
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
  },
  containerWide: {
    marginTop: 0,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  title: { color: colors.amber, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  sub: { color: colors.textMuted, fontSize: 10, flex: 1, textAlign: 'right' },
  saveRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  saveInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    fontWeight: '600',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.amber,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  saveBtnText: { color: '#0F172A', fontSize: 11, fontWeight: '900' },
  empty: { color: colors.textMuted, fontSize: 11, textAlign: 'center', paddingVertical: 10 },
  list: { gap: 8, paddingBottom: 4 },
  card: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 10,
    width: 140,
  },
  cardNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardName: { color: colors.text, fontSize: 12, fontWeight: '800', flex: 1 },
  cardSub: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  cardActions: { flexDirection: 'row', gap: 6, marginTop: 8 },
  applyBtn: {
    flex: 1,
    backgroundColor: `${colors.amber}22`,
    borderWidth: 1,
    borderColor: colors.amber,
    borderRadius: 7,
    paddingVertical: 5,
    alignItems: 'center',
  },
  applyBtnText: { color: colors.amber, fontSize: 10, fontWeight: '900' },
  deleteBtn: {
    padding: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#EF444430',
    backgroundColor: '#EF444415',
    alignItems: 'center',
    justifyContent: 'center',
  },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  renameInput: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    color: colors.text,
    paddingHorizontal: 6,
    paddingVertical: 4,
    fontSize: 11,
  },
  iconBtn: { padding: 3 },
  compareToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${colors.cyan}80`,
    backgroundColor: colors.cyanTint,
  },
  compareToggleBtnActive: {
    backgroundColor: colors.amber,
    borderColor: colors.amber,
  },
  compareToggleBtnDisabled: {
    opacity: 0.4,
  },
  compareToggleText: {
    color: colors.cyan,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  compareToggleTextActive: {
    color: '#0F172A',
  },
  compareBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: `${colors.cyan}55`,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  compareBarText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  compareLaunchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.amber,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  compareLaunchBtnText: {
    color: '#0F172A',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  cardSelectedA: {
    borderColor: colors.amber,
    backgroundColor: `${colors.amber}14`,
  },
  cardSelectedB: {
    borderColor: colors.cyan,
    backgroundColor: `${colors.cyan}14`,
  },
  selectBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectBadgeA: {
    backgroundColor: colors.amber,
  },
  selectBadgeB: {
    backgroundColor: colors.cyan,
  },
  selectBadgeText: {
    color: '#0F172A',
    fontSize: 10,
    fontWeight: '900',
  },
  cardWeaponTag: {
    color: colors.cyan,
    fontSize: 9.5,
    fontWeight: '800',
    marginTop: 2,
  },
  pickHint: {
    marginTop: 8,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: 5,
    alignItems: 'center',
  },
  pickHintA: {
    borderColor: colors.amber,
    backgroundColor: colors.amberTint,
  },
  pickHintB: {
    borderColor: colors.cyan,
    backgroundColor: colors.cyanTint,
  },
  pickHintText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
  },
  pickHintTextA: {
    color: colors.amber,
  },
  pickHintTextB: {
    color: colors.cyan,
  },
});
