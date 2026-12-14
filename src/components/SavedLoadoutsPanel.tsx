/**
 * SavedLoadoutsPanel.tsx
 * Shows an operator's saved custom loadouts; allows applying, renaming, and deleting.
 * Visible in the Armory under the attachment selector for authenticated users.
 */
import React, { useState, useEffect } from 'react';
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
import { Bookmark, Trash2, Pencil, Check, X, PlusCircle } from 'lucide-react-native';
import { AttachmentSlot, Weapon } from '../data/weapons';
import {
  SavedLoadout,
  fetchUserLoadouts,
  saveLoadout,
  renameLoadout,
  deleteLoadout,
} from '../utils/userDataService';
import { colors } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

interface Props {
  operatorId: string;
  currentWeapon: Weapon;
  currentAttachments: Partial<Record<AttachmentSlot, string>>;
  onApplyLoadout: (attachments: Partial<Record<AttachmentSlot, string>>) => void;
}

export const SavedLoadoutsPanel: React.FC<Props> = ({
  operatorId,
  currentWeapon,
  currentAttachments,
  onApplyLoadout,
}) => {
  const { isWide } = useResponsiveLayout();
  const [loadouts, setLoadouts] = useState<SavedLoadout[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingName, setSavingName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const weaponLoadouts = loadouts.filter((l) => l.weaponId === currentWeapon.id);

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
      if (res.success) setLoadouts((prev) => prev.filter((l) => l.id !== id));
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
        <Text style={styles.sub}>{currentWeapon.name}</Text>
      </View>

      {/* Save current loadout */}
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

      {/* Loadouts list */}
      {loading ? (
        <ActivityIndicator color={colors.amber} style={{ marginVertical: 10 }} />
      ) : weaponLoadouts.length === 0 ? (
        <Text style={styles.empty}>No saved loadouts for {currentWeapon.name} yet.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}>
          {weaponLoadouts.map((l) => (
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
          ))}
        </ScrollView>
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
});
