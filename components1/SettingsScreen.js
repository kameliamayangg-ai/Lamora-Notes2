import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';
import EditProfileScreen from './EditProfileScreen';
import BottomNav from '../components/ui/BottomNav';

const STORAGE_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB

function formatSize(bytes) {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export default function SettingsScreen({ onNavigate, activeTab }) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [profile, setProfile] = useState(null);
  const [usedBytes, setUsedBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState(new Date());
  const [showEditProfile, setShowEditProfile] = useState(false);

  useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setEmail(user.email);

    let { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!profileData) {
      const { data: created } = await supabase
        .from('profiles')
        .insert({ id: user.id, full_name: user.email.split('@')[0] })
        .select()
        .single();
      profileData = created;
    }

    setProfile(profileData);
    await calculateStorageUsage(user.id);
    setLoading(false);
  }

  async function calculateStorageUsage(userId) {
    const { data, error } = await supabase.storage.from('note-media').list(userId, { limit: 1000 });
    if (error || !data) {
      setUsedBytes(0);
      return;
    }
    const total = data.reduce((sum, file) => sum + (file.metadata?.size || 0), 0);
    setUsedBytes(total);
  }

  async function handleSync() {
    setSyncing(true);
    await loadAll();
    setLastSynced(new Date());
    setSyncing(false);
  }

  function comingSoon(title) {
    Alert.alert(title, 'Pengaturan ini akan segera hadir.');
  }

  function handleLogout() {
    Alert.alert('Keluar Akun', 'Yakin ingin keluar dari sesi ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Keluar',
        style: 'destructive',
        onPress: async () => {
          await supabase.auth.signOut();
        },
      },
    ]);
  }

  if (showEditProfile) {
    return (
      <EditProfileScreen
        profile={profile}
        email={email}
        onClose={() => setShowEditProfile(false)}
        onSaved={() => {
          setShowEditProfile(false);
          loadAll();
        }}
      />
    );
  }

  const usedPercent = Math.min(100, (usedBytes / STORAGE_QUOTA_BYTES) * 100);
  const displayName = profile?.full_name || email.split('@')[0];

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.brand}>Lamora</Text>
        <TouchableOpacity style={styles.headerIconButton} activeOpacity={0.7}>
          <Ionicons name="notifications-outline" size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Pengaturan & Profil</Text>
        <Text style={styles.pageSubtitle}>Kelola data akun, preferensi & keamanan</Text>

        {/* KARTU PROFIL */}
        <TouchableOpacity style={styles.profileCard} onPress={() => setShowEditProfile(true)} activeOpacity={0.8}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarFallbackText}>{displayName.charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>{displayName}</Text>
            <Text style={styles.profileEmail}>{email}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>✨ Pro Member</Text>
              </View>
              <View style={[styles.badge, styles.badgeSecondary]}>
                <Text style={[styles.badgeText, { color: COLORS.primary }]}>Paket Personal</Text>
              </View>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} />
        </TouchableOpacity>

        {/* KARTU PENYIMPANAN */}
        <View style={styles.storageCard}>
          <View style={styles.storageTopRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="cloud-outline" size={20} color={COLORS.primary} />
              <Text style={styles.storageLabel}>Penyimpanan Cloud</Text>
            </View>
            <Text style={styles.storageValue}>
              {loading ? '...' : `${formatSize(usedBytes)} / 15 GB`}
            </Text>
          </View>
          <View style={styles.storageBarBg}>
            <View style={[styles.storageBarFill, { width: `${usedPercent}%` }]} />
          </View>
          <View style={styles.storageBottomRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={styles.greenDot} />
              <Text style={styles.storageSyncText}>
                Tersinkron {lastSynced.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
            <TouchableOpacity onPress={handleSync} activeOpacity={0.7} disabled={syncing}>
              {syncing ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Text style={styles.syncLink}>Sinkronkan</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.sectionLabel}>AKUN & PREFERENSI</Text>
        <View style={styles.groupCard}>
          <SettingRow
            icon="person-outline"
            iconBg={COLORS.primarySoft}
            iconColor={COLORS.primary}
            title="Akun"
            subtitle="Informasi pribadi, kata sandi & keamanan"
            onPress={() => setShowEditProfile(true)}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="notifications-outline"
            iconBg={COLORS.warningSoft}
            iconColor={COLORS.warning}
            title="Notifikasi"
            subtitle="Pengingat jadwal, email harian & push"
            rightBadge="Aktif"
            onPress={() => comingSoon('Notifikasi')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="color-palette-outline"
            iconBg={COLORS.infoSoft}
            iconColor={COLORS.info}
            title="Tampilan & Tema"
            subtitle="Mode terang, warna aksen & ukuran font"
            rightBadge="Terang"
            onPress={() => comingSoon('Tampilan & Tema')}
          />
        </View>

        <Text style={styles.sectionLabel}>SISTEM & BANTUAN</Text>
        <View style={styles.groupCard}>
          <SettingRow
            icon="globe-outline"
            iconBg={COLORS.successSoft}
            iconColor={COLORS.success}
            title="Bahasa"
            subtitle="Pilihan bahasa antarmuka aplikasi"
            rightBadge="Indonesia"
            onPress={() => comingSoon('Bahasa')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="help-circle-outline"
            iconBg="#E1F4F5"
            iconColor="#3FA9B0"
            title="Pusat Bantuan & FAQ"
            subtitle="Panduan penggunaan & hubungi kami"
            onPress={() => Alert.alert('Pusat Bantuan', 'Hubungi tim support kami.')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="shield-checkmark-outline"
            iconBg="#EFEAF7"
            iconColor="#8C7FAE"
            title="Tentang & Kebijakan Privasi"
            subtitle="Versi 1.0.0"
            onPress={() => Alert.alert('Tentang Lamora', 'Lamora v1.0.0')}
          />
        </View>

        <Text style={styles.sectionLabel}>SESI</Text>
        <TouchableOpacity style={styles.logoutCard} onPress={handleLogout} activeOpacity={0.7}>
          <View style={[styles.iconWrapper, { backgroundColor: COLORS.dangerSoft }]}>
            <Ionicons name="log-out-outline" size={20} color={COLORS.danger} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.logoutTitle}>Keluar Akun</Text>
            <Text style={styles.logoutSubtitle}>Keluar dari sesi perangkat ini dengan aman</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.danger} />
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Lamora App v1.0.0</Text>
          <Text style={styles.footerTagline}>Dibuat dengan cinta untuk produktivitas ☁️</Text>
        </View>
      </ScrollView>

      <BottomNav activeTab={activeTab} onNavigate={onNavigate} />
    </View>
  );
}

function SettingRow({ icon, iconBg, iconColor, title, subtitle, rightBadge, onPress }) {
  return (
    <TouchableOpacity style={styles.settingRow} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.iconWrapper, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={20} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingSubtitle}>{subtitle}</Text>
      </View>
      {rightBadge ? (
        <View style={styles.rightBadge}>
          <Text style={styles.rightBadgeText}>{rightBadge}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={COLORS.border} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  brand: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 20, paddingBottom: 40 },
  pageTitle: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  pageSubtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 24 },
  
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },
  avatarImage: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: { color: '#fff', fontWeight: '800', fontSize: 24 },
  profileName: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  profileEmail: { fontSize: 14, color: COLORS.textSecondary, marginTop: 2 },
  badge: { backgroundColor: COLORS.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  badgeSecondary: { backgroundColor: COLORS.primarySoft },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#fff' },
  
  storageCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },
  storageTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  storageLabel: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  storageValue: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  storageBarBg: { height: 8, backgroundColor: COLORS.bgSubtle, borderRadius: 4, marginBottom: 12, overflow: 'hidden' },
  storageBarFill: { height: 8, backgroundColor: COLORS.primary, borderRadius: 4 },
  storageBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.success },
  storageSyncText: { fontSize: 12, color: COLORS.textMuted },
  syncLink: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    marginBottom: 12,
    marginTop: 8,
  },
  groupCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 16,
  },
  iconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  settingSubtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  rightBadge: { backgroundColor: COLORS.bgSubtle, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, marginRight: 8 },
  rightBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },
  divider: { height: 1, backgroundColor: COLORS.borderSoft, marginLeft: 72 },
  
  logoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: COLORS.dangerSoft, // Border tipis warna merah
    ...SHADOW.card,
  },
  logoutTitle: { fontSize: 15, fontWeight: '700', color: COLORS.danger },
  logoutSubtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  
  footer: { alignItems: 'center', marginTop: 8 },
  footerText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  footerTagline: { fontSize: 11, color: COLORS.border, marginTop: 6, textAlign: 'center' },
});