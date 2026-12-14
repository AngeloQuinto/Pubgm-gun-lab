import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import {
  Shield,
  Users,
  Search,
  UserCheck,
  UserX,
  Trash2,
  ArrowLeft,
  RefreshCw,
  Crown,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react-native';
import { colors } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import {
  UserProfile,
  fetchAllOperators,
  subscribeToOperators,
  updateOperatorRole,
  toggleOperatorStatus,
  deleteOperator,
} from '../utils/authService';
import { getErrorMessage, showAlert, showConfirm } from '../utils/errorUtils';

interface Props {
  onBack: () => void;
  currentUser: UserProfile | null;
}

export const AdminManagementScreen: React.FC<Props> = ({ onBack, currentUser }) => {
  const { isLandscape, isWide } = useResponsiveLayout();
  const [operators, setOperators] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [retrying, setRetrying] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterRole, setFilterRole] = useState<'ALL' | 'admin' | 'operator'>('ALL');

  const loadOperators = useCallback(async (isRetry = false) => {
    if (isRetry) {
      setRetrying(true);
    }
    try {
      const res = await fetchAllOperators();
      if (res.error) {
        setError(res.error);
      } else {
        setError(null);
        setOperators(res.operators);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load operators.'));
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    // Subscribe to real-time updates from Firestore
    const unsubscribe = subscribeToOperators(
      (data) => {
        if (cancelled) return;
        setOperators(data);
        setError(null);
        setLoading(false);
      },
      (subError) => {
        if (cancelled) return;
        setError(subError);
        setLoading(false);
      }
    );

    // Initial fetch in case snapshot takes a second
    fetchAllOperators()
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error);
        } else {
          setError(null);
          if (res.operators.length > 0) {
            setOperators(res.operators);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(getErrorMessage(err, 'Failed to load operators.'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const handleToggleRole = (user: UserProfile) => {
    if (!user.id) return;
    const targetRole = user.role === 'admin' ? 'operator' : 'admin';

    showConfirm({
      title: 'Modify Role',
      message: `Change role of ${user.inGameName} to ${targetRole.toUpperCase()}?`,
      onConfirm: async () => {
        try {
          const res = await updateOperatorRole(user.id!, targetRole);
          if (res.success) {
            setOperators((prev) =>
              prev.map((o) => (o.id === user.id ? { ...o, role: targetRole } : o))
            );
          } else {
            showAlert('Error', res.error || 'Failed to update user role.');
          }
        } catch (err) {
          showAlert('Error', getErrorMessage(err, 'Failed to update user role.'));
        }
      },
    });
  };

  const handleToggleStatus = (user: UserProfile) => {
    if (!user.id) return;
    const isSuspended = user.status === 'suspended';
    const actionText = isSuspended ? 'ACTIVATE' : 'SUSPEND';

    showConfirm({
      title: `${actionText} Account`,
      message: `Are you sure you want to ${actionText.toLowerCase()} ${user.inGameName}?`,
      destructive: !isSuspended,
      onConfirm: async () => {
        try {
          const res = await toggleOperatorStatus(user.id!, user.status);
          if (res.success) {
            setOperators((prev) =>
              prev.map((o) =>
                o.id === user.id ? { ...o, status: isSuspended ? 'active' : 'suspended' } : o
              )
            );
          } else {
            showAlert('Error', res.error || 'Failed to change account status.');
          }
        } catch (err) {
          showAlert('Error', getErrorMessage(err, 'Failed to change account status.'));
        }
      },
    });
  };

  const handleDeleteUser = (user: UserProfile) => {
    if (!user.id) return;

    showConfirm({
      title: 'Delete Operator Account',
      message: `Permanently delete ${user.inGameName} from the database? This cannot be undone.`,
      confirmText: 'Delete Permanently',
      destructive: true,
      onConfirm: async () => {
        try {
          const res = await deleteOperator(user.id!);
          if (res.success) {
            setOperators((prev) => prev.filter((o) => o.id !== user.id));
          } else {
            showAlert('Error', res.error || 'Failed to delete user.');
          }
        } catch (err) {
          showAlert('Error', getErrorMessage(err, 'Failed to delete user.'));
        }
      },
    });
  };

  const filtered = operators.filter((u) => {
    const matchesSearch =
      u.inGameName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.firstName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.lastName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = filterRole === 'ALL' || u.role === filterRole;
    return matchesSearch && matchesRole;
  });

  const totalAdmins = operators.filter((u) => u.role === 'admin').length;
  const totalActive = operators.filter((u) => u.status !== 'suspended').length;

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={[styles.header, isLandscape && styles.headerCompact]}>
        <TouchableOpacity style={styles.backButton} onPress={onBack} activeOpacity={0.7}>
          <ArrowLeft size={18} color="#F8FAFC" />
          <Text style={styles.backButtonText}>Armory</Text>
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>ADMIN CONSOLE</Text>
          <Text style={styles.headerSubtitle}>Firebase Account Management</Text>
        </View>

        <View style={styles.adminBadge}>
          <Crown size={12} color="#F59E0B" />
          <Text style={styles.adminBadgeText}>ADMIN</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
        showsVerticalScrollIndicator={false}
      >
        {/* Metric Cards */}
        <View style={styles.metricsRow}>
          <View style={styles.statCard}>
            <Users size={18} color="#38BDF8" />
            <Text style={styles.statNumber}>{operators.length}</Text>
            <Text style={styles.statLabel}>TOTAL OPERATORS</Text>
          </View>

          <View style={styles.statCard}>
            <Shield size={18} color="#F59E0B" />
            <Text style={[styles.statNumber, { color: '#F59E0B' }]}>{totalAdmins}</Text>
            <Text style={styles.statLabel}>ADMIN ACCOUNTS</Text>
          </View>

          <View style={styles.statCard}>
            <CheckCircle size={18} color="#10B981" />
            <Text style={[styles.statNumber, { color: '#10B981' }]}>{totalActive}</Text>
            <Text style={styles.statLabel}>ACTIVE OPERATORS</Text>
          </View>
        </View>

        {/* Search & Filter Controls */}
        <View style={[styles.searchRow, isWide ? styles.searchRowWide : styles.searchRowPortrait]}>
          <View style={[styles.searchInputWrapper, isWide ? styles.searchInputWrapperWide : styles.searchInputWrapperPortrait]}>
            <Search size={16} color="#64748B" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by IGN or name..."
              placeholderTextColor="#64748B"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <View style={styles.filterGroup}>
            {(['ALL', 'admin', 'operator'] as const).map((r) => (
              <TouchableOpacity
                key={r}
                style={[styles.filterChip, filterRole === r && styles.filterChipActive]}
                onPress={() => setFilterRole(r)}
              >
                <Text
                  style={[styles.filterChipText, filterRole === r && styles.filterChipTextActive]}
                >
                  {r.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* User Accounts List */}
        <View style={styles.listSection}>
          <Text style={styles.listSectionTitle}>
            REGISTERED ACCOUNTS ({filtered.length})
          </Text>

          {error && operators.length > 0 && (
            <View style={styles.errorBanner}>
              <AlertTriangle size={16} color="#EF4444" />
              <Text style={styles.errorBannerText}>{error}</Text>
              <TouchableOpacity
                style={styles.retryChip}
                onPress={() => void loadOperators(true)}
                disabled={retrying}
                activeOpacity={0.7}
              >
                <RefreshCw size={12} color="#F59E0B" />
                <Text style={styles.retryChipText}>{retrying ? '...' : 'Retry'}</Text>
              </TouchableOpacity>
            </View>
          )}

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color="#F59E0B" />
              <Text style={styles.loadingText}>Connecting to Firebase Firestore...</Text>
            </View>
          ) : error && operators.length === 0 ? (
            <View style={styles.emptyCard}>
              <AlertTriangle size={32} color="#EF4444" />
              <Text style={styles.emptyTitle}>Failed to Load Operators</Text>
              <Text style={styles.emptySub}>{error}</Text>
              <TouchableOpacity
                style={[styles.retryButton, retrying && { opacity: 0.6 }]}
                onPress={() => void loadOperators(true)}
                disabled={retrying}
                activeOpacity={0.8}
              >
                <RefreshCw size={14} color="#020617" />
                <Text style={styles.retryButtonText}>
                  {retrying ? 'RETRYING...' : 'RETRY CONNECTION'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.emptyCard}>
              <AlertTriangle size={32} color="#64748B" />
              <Text style={styles.emptyTitle}>No Operators Found</Text>
              <Text style={styles.emptySub}>
                {searchQuery ? 'Try matching another search keyword.' : 'Accounts will show here once registered.'}
              </Text>
            </View>
          ) : (
            <View style={isWide ? styles.userGrid : styles.userStack}>
              {filtered.map((user) => {
                const isAdmin = user.role === 'admin';
                const isSuspended = user.status === 'suspended';

                return (
                  <View key={user.id || user.inGameName} style={[styles.userCard, isWide ? styles.userCardGrid : styles.userCardStack]}>
                  {/* Left Column: User details */}
                  <View style={styles.userInfo}>
                    <View style={styles.userHeading}>
                      <Text style={styles.userIGN}>{user.inGameName}</Text>
                      {isAdmin && (
                        <View style={styles.roleTagAdmin}>
                          <Crown size={10} color="#F59E0B" />
                          <Text style={styles.roleTagTextAdmin}>ADMIN</Text>
                        </View>
                      )}
                      {isSuspended && (
                        <View style={styles.statusTagSuspended}>
                          <Text style={styles.statusTagTextSuspended}>SUSPENDED</Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.userName}>
                      {user.firstName} {user.lastName} · {user.gender} · {user.age} yrs
                    </Text>

                    <Text style={styles.userDate}>
                      Joined: {new Date(user.signedInAt).toLocaleDateString()}
                    </Text>
                  </View>

                  {/* Right Column: Actions */}
                  <View style={styles.actionCol}>
                    <TouchableOpacity
                      style={[styles.actionBtn, isAdmin && styles.actionBtnAdminActive]}
                      onPress={() => handleToggleRole(user)}
                      activeOpacity={0.7}
                    >
                      <Crown size={12} color={isAdmin ? '#F59E0B' : '#94A3B8'} />
                      <Text
                        style={[
                          styles.actionBtnText,
                          isAdmin && { color: '#F59E0B', fontWeight: '800' },
                        ]}
                      >
                        {isAdmin ? 'Demote' : 'Make Admin'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        isSuspended ? styles.actionBtnActive : styles.actionBtnWarn,
                      ]}
                      onPress={() => handleToggleStatus(user)}
                      activeOpacity={0.7}
                    >
                      {isSuspended ? (
                        <>
                          <UserCheck size={12} color="#10B981" />
                          <Text style={[styles.actionBtnText, { color: '#10B981' }]}>Activate</Text>
                        </>
                      ) : (
                        <>
                          <UserX size={12} color="#F59E0B" />
                          <Text style={[styles.actionBtnText, { color: '#F59E0B' }]}>Suspend</Text>
                        </>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, styles.actionBtnDanger]}
                      onPress={() => handleDeleteUser(user)}
                      activeOpacity={0.7}
                    >
                      <Trash2 size={12} color="#EF4444" />
                      <Text style={[styles.actionBtnText, { color: '#EF4444' }]}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerCompact: {
    paddingVertical: 8,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  backButtonText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  headerTitleContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  headerSubtitle: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.amberTint,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  adminBadgeText: {
    color: '#F59E0B',
    fontSize: 10,
    fontWeight: '900',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  scrollContentWide: {
    maxWidth: 1000,
    width: '100%',
    alignSelf: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  statNumber: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '900',
    marginVertical: 4,
  },
  statLabel: {
    color: '#64748B',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  searchRow: {
    marginBottom: 16,
  },
  searchRowPortrait: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 0,
  },
  searchRowWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchInputWrapper: {
    position: 'relative',
    justifyContent: 'center',
    marginBottom: 10,
  },
  searchInputWrapperPortrait: {
    flex: 0,
    marginBottom: 10,
  },
  searchInputWrapperWide: {
    flex: 1,
    marginBottom: 0,
  },
  userStack: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    width: '100%',
    gap: 0,
  },
  userGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    gap: 10,
  },
  userCardStack: {
    flexBasis: 'auto',
    flexGrow: 0,
    width: '100%',
    marginBottom: 10,
  },
  userCardGrid: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 0,
    marginBottom: 0,
  },
  searchIcon: {
    position: 'absolute',
    left: 12,
    zIndex: 1,
  },
  searchInput: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    color: '#F8FAFC',
    paddingLeft: 38,
    paddingRight: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  filterGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  filterChipActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  filterChipText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: '#0F172A',
    fontWeight: '900',
  },
  listSection: {
    marginTop: 4,
  },
  listSectionTitle: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 10,
  },
  emptyCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  emptyTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 10,
  },
  emptySub: {
    color: '#64748B',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
  userCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  userInfo: {
    flex: 1,
    marginRight: 10,
  },
  userHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  userIGN: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '900',
  },
  roleTagAdmin: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F59E0B20',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    gap: 3,
  },
  roleTagTextAdmin: {
    color: '#F59E0B',
    fontSize: 9,
    fontWeight: '900',
  },
  statusTagSuspended: {
    backgroundColor: '#EF444420',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  statusTagTextSuspended: {
    color: '#EF4444',
    fontSize: 9,
    fontWeight: '900',
  },
  userName: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  userDate: {
    color: '#475569',
    fontSize: 10,
  },
  actionCol: {
    flexDirection: 'column',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  actionBtnAdminActive: {
    backgroundColor: '#F59E0B15',
    borderWidth: 1,
    borderColor: '#F59E0B40',
  },
  actionBtnActive: {
    backgroundColor: '#10B98115',
    borderWidth: 1,
    borderColor: '#10B98140',
  },
  actionBtnWarn: {
    backgroundColor: '#F59E0B15',
    borderWidth: 1,
    borderColor: '#F59E0B40',
  },
  actionBtnDanger: {
    backgroundColor: '#EF444415',
    borderWidth: 1,
    borderColor: '#EF444440',
  },
  actionBtnText: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
  },
  errorBannerText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '600',
  },
  retryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.40)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  retryChipText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '800',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 14,
  },
  retryButtonText: {
    color: '#020617',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
