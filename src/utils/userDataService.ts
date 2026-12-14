/**
 * userDataService.ts
 * Persists per-operator data to Firestore + AsyncStorage cache:
 *   • Nerf/Buff adjustments (admin weapon tuning)
 *   • Click analytics
 *   • Saved custom loadouts (stored on operators/{docId}.savedLoadouts + AsyncStorage fallback)
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../config/firebase';
import {
  doc,
  getDoc,
  setDoc,
} from 'firebase/firestore';
import { WeaponNerfBuffAdjustment, AttachmentSlot } from '../data/weapons';

// ─── Firestore collections ───────────────────────────────────────────────────
const GLOBAL_TUNING_COLLECTION = 'weapon_tuning';
const OPERATORS_COLLECTION     = 'operators';
const ANALYTICS_DOC_PATH       = 'analytics/click_counts';

// ─── AsyncStorage cache keys ─────────────────────────────────────────────────
const NERF_BUFF_CACHE_KEY   = '@gunlab_nerfbuff_v1';
const CLICK_COUNT_CACHE_KEY = '@gunlab_clicks_v1';
const LOADOUTS_CACHE_PREFIX = '@gunlab_loadouts_v1_';

// ─── Types ───────────────────────────────────────────────────────────────────
export interface SavedLoadout {
  id: string;
  name: string;
  weaponId: string;
  attachments: Partial<Record<AttachmentSlot, string>>;
  createdAt: string;
  operatorId: string;
}

function normalizeOperatorDocId(operatorId: string): string {
  return operatorId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'default_operator';
}

function cleanAttachments(
  attachments: Partial<Record<AttachmentSlot, string>>,
): Partial<Record<AttachmentSlot, string>> {
  const cleaned: Partial<Record<AttachmentSlot, string>> = {};
  (Object.entries(attachments) as [AttachmentSlot, string | undefined][]).forEach(([slot, id]) => {
    if (typeof id === 'string' && id.trim().length > 0) {
      cleaned[slot] = id;
    }
  });
  return cleaned;
}

async function readCachedLoadouts(docId: string): Promise<SavedLoadout[]> {
  try {
    const raw = await AsyncStorage.getItem(`${LOADOUTS_CACHE_PREFIX}${docId}`);
    if (raw) return JSON.parse(raw) as SavedLoadout[];
  } catch { /* ignore */ }
  return [];
}

async function writeCachedLoadouts(docId: string, list: SavedLoadout[]): Promise<void> {
  try {
    await AsyncStorage.setItem(`${LOADOUTS_CACHE_PREFIX}${docId}`, JSON.stringify(list));
  } catch { /* ignore */ }
}

async function syncLoadoutsToFirestore(docId: string, list: SavedLoadout[]): Promise<void> {
  try {
    const opRef = doc(db, OPERATORS_COLLECTION, docId);
    await setDoc(opRef, { savedLoadouts: list }, { merge: true });
  } catch (err) {
    // Keep local AsyncStorage copy even if Firestore rules block or device is offline
    console.warn('Loadout Firestore sync skipped (saved locally):', err);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// NERF / BUFF TUNING (global — admin writes, all users read)
// ═══════════════════════════════════════════════════════════════════════════════

export async function saveNerfBuffMap(
  map: Record<string, WeaponNerfBuffAdjustment>,
): Promise<void> {
  try {
    await AsyncStorage.setItem(NERF_BUFF_CACHE_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
  try {
    const ref = doc(db, GLOBAL_TUNING_COLLECTION, 'adjustments');
    await setDoc(ref, { map, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.warn('Failed to save nerf/buff map to Firestore:', err);
  }
}

export async function loadNerfBuffMap(): Promise<Record<string, WeaponNerfBuffAdjustment>> {
  try {
    const ref = doc(db, GLOBAL_TUNING_COLLECTION, 'adjustments');
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data()?.map) {
      const map = snap.data()!.map as Record<string, WeaponNerfBuffAdjustment>;
      await AsyncStorage.setItem(NERF_BUFF_CACHE_KEY, JSON.stringify(map));
      return map;
    }
  } catch {
    // fall through to cache
  }
  try {
    const raw = await AsyncStorage.getItem(NERF_BUFF_CACHE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, WeaponNerfBuffAdjustment>;
  } catch { /* ignore */ }
  return {};
}

// ═══════════════════════════════════════════════════════════════════════════════
// CLICK ANALYTICS (global aggregate)
// ═══════════════════════════════════════════════════════════════════════════════

export async function saveClickCounts(
  counts: Record<string, number>,
): Promise<void> {
  try {
    await AsyncStorage.setItem(CLICK_COUNT_CACHE_KEY, JSON.stringify(counts));
  } catch { /* ignore */ }
  try {
    const ref = doc(db, ANALYTICS_DOC_PATH);
    await setDoc(ref, { counts, updatedAt: new Date().toISOString() });
  } catch { /* ignore */ }
}

export async function loadClickCounts(): Promise<Record<string, number>> {
  try {
    const ref = doc(db, ANALYTICS_DOC_PATH);
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data()?.counts) {
      const counts = snap.data()!.counts as Record<string, number>;
      await AsyncStorage.setItem(CLICK_COUNT_CACHE_KEY, JSON.stringify(counts));
      return counts;
    }
  } catch { /* fall through */ }
  try {
    const raw = await AsyncStorage.getItem(CLICK_COUNT_CACHE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, number>;
  } catch { /* ignore */ }
  return {};
}

// ═══════════════════════════════════════════════════════════════════════════════
// USER SAVED LOADOUTS (per-operator on operators/{docId} + AsyncStorage cache)
// ═══════════════════════════════════════════════════════════════════════════════

export async function fetchUserLoadouts(operatorId: string): Promise<SavedLoadout[]> {
  const docId = normalizeOperatorDocId(operatorId);
  try {
    const opRef = doc(db, OPERATORS_COLLECTION, docId);
    const snap = await getDoc(opRef);
    if (snap.exists()) {
      const remote = snap.data()?.savedLoadouts;
      if (Array.isArray(remote)) {
        const sorted = [...(remote as SavedLoadout[])].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
        await writeCachedLoadouts(docId, sorted);
        return sorted;
      }
    }
  } catch {
    // Fall through to local AsyncStorage cache
  }
  const cached = await readCachedLoadouts(docId);
  return cached.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function saveLoadout(
  operatorId: string,
  weaponId: string,
  attachments: Partial<Record<AttachmentSlot, string>>,
  name: string,
): Promise<{ success: boolean; loadout?: SavedLoadout; error?: string }> {
  try {
    const docId = normalizeOperatorDocId(operatorId);
    const loadout: SavedLoadout = {
      id: `${docId}_${weaponId}_${Date.now()}`,
      name: name.trim() || `${weaponId.toUpperCase()} Build`,
      weaponId,
      attachments: cleanAttachments(attachments),
      operatorId: docId,
      createdAt: new Date().toISOString(),
    };

    const existing = await fetchUserLoadouts(operatorId);
    const nextList = [loadout, ...existing];

    await writeCachedLoadouts(docId, nextList);
    await syncLoadoutsToFirestore(docId, nextList);

    return { success: true, loadout };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save loadout';
    return { success: false, error: msg };
  }
}

export async function renameLoadout(
  operatorId: string,
  loadoutId: string,
  newName: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const docId = normalizeOperatorDocId(operatorId);
    const existing = await fetchUserLoadouts(operatorId);
    const nextList = existing.map((l) =>
      l.id === loadoutId ? { ...l, name: newName.trim() } : l,
    );

    await writeCachedLoadouts(docId, nextList);
    await syncLoadoutsToFirestore(docId, nextList);

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to rename loadout';
    return { success: false, error: msg };
  }
}

export async function deleteLoadout(
  operatorId: string,
  loadoutId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const docId = normalizeOperatorDocId(operatorId);
    const existing = await fetchUserLoadouts(operatorId);
    const nextList = existing.filter((l) => l.id !== loadoutId);

    await writeCachedLoadouts(docId, nextList);
    await syncLoadoutsToFirestore(docId, nextList);

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to delete loadout';
    return { success: false, error: msg };
  }
}
