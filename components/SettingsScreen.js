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
import EditProfileScreen from './EditProfileScreen';

const STORAGE_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB - batas tampilan saja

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

  // Halaman Edit Profil sekarang halaman penuh terpisah, bukan modal.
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

  // Tampilkan halaman Edit Profil menggantikan seluruh layar Settings.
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
      <View style={styles.header}>
        <Text style={styles.brand}>Lamora</Text>
        <TouchableOpacity style={styles.bellButton} activeOpacity={0.7}>
          <Ionicons name="notifications-outline" size={18} color="#8B6FD1" />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Pengaturan & Profil</Text>
        <Text style={styles.pageSubtitle}>Kelola data akun, preferensi & keamanan</Text>

        <TouchableOpacity
          style={styles.profileCard}
          onPress={() => setShowEditProfile(true)}
          activeOpacity={0.7}
        >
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
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>✨ Pro Member</Text>
              </View>
              <View style={[styles.badge, styles.badgeSecondary]}>
                <Text style={[styles.badgeText, styles.badgeSecondaryText]}>Paket Personal</Text>
              </View>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#C6B8E8" />
        </TouchableOpacity>

        <View style={styles.storageCard}>
          <View style={styles.storageTopRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="cloud-outline" size={16} color="#8B6FD1" />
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={styles.greenDot} />
              <Text style={styles.storageSyncText}>
                Tersinkron {lastSynced.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
            <TouchableOpacity onPress={handleSync} activeOpacity={0.7} disabled={syncing}>
              {syncing ? (
                <ActivityIndicator size="small" color="#8B6FD1" />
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
            iconBg="#EDE4FA"
            iconColor="#8B6FD1"
            title="Akun"
            subtitle="Informasi pribadi, kata sandi & keamanan"
            onPress={() => setShowEditProfile(true)}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="notifications-outline"
            iconBg="#FBF0DE"
            iconColor="#D19B4F"
            title="Notifikasi"
            subtitle="Pengingat jadwal, email harian & push"
            rightBadge="Aktif"
            onPress={() => comingSoon('Notifikasi')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="color-palette-outline"
            iconBg="#E1EBFB"
            iconColor="#4F86D1"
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
            iconBg="#E4F5EB"
            iconColor="#4A9B6E"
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
            onPress={() =>
              Alert.alert(
                'Pusat Bantuan',
                'Untuk pertanyaan seputar Lamora, hubungi tim kami melalui email support.'
              )
            }
          />
          <View style={styles.divider} />
          <SettingRow
            icon="shield-checkmark-outline"
            iconBg="#EFEAF7"
            iconColor="#8C7FAE"
            title="Tentang & Kebijakan Privasi"
            subtitle="Versi 1.0.0"
            onPress={() =>
              Alert.alert(
                'Tentang Lamora',
                'Lamora v1.0.0\n\nAplikasi catatan personal dengan fitur AI, dibangun dengan React Native & Supabase.'
              )
            }
          />
        </View>

        <Text style={styles.sectionLabel}>SESI</Text>
        <TouchableOpacity style={styles.logoutCard} onPress={handleLogout} activeOpacity={0.7}>
          <View style={[styles.iconWrapper, { backgroundColor: '#FCE4E4' }]}>
            <Ionicons name="log-out-outline" size={18} color="#E05C5C" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.logoutTitle}>Keluar Akun</Text>
            <Text style={styles.logoutSubtitle}>Keluar dari sesi perangkat ini dengan aman</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#E8A9A9" />
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Lamora App v1.0.0</Text>
          <Text style={styles.footerTagline}>Dibuat dengan cinta untuk produktivitas yang tenang ☁️</Text>
        </View>
      </ScrollView>

      <View style={[styles.bottomNav, { paddingBottom: insets.bottom + 8 }]}>
        {[
          { name: 'Home', icon: 'home-outline', activeIcon: 'home' },
          { name: 'Notes', icon: 'document-text-outline', activeIcon: 'document-text' },
          { name: 'Tasks', icon: 'checkbox-outline', activeIcon: 'checkbox' },
          { name: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
          { name: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
        ].map((item) => {
          const isActive = activeTab === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={styles.navItem}
              activeOpacity={0.7}
              onPress={() => onNavigate(item.name)}
            >
              <Ionicons
                name={isActive ? item.activeIcon : item.icon}
                size={24}
                color={isActive ? '#8B6FD1' : '#B3A6D9'}
              />
              <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function SettingRow({ icon, iconBg, iconColor, title, subtitle, rightBadge, onPress }) {
  return (
    <TouchableOpacity style={styles.settingRow} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.iconWrapper, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={18} color={iconColor} />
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
      <Ionicons name="chevron-forward" size={16} color="#D9CCEE" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 8,
  },
  brand: { fontSize: 18, fontWeight: '700', color: '#8B6FD1' },
  bellButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 20, paddingBottom: 30 },
  pageTitle: { fontSize: 20, fontWeight: '700', color: '#3A2E5C', marginTop: 8 },
  pageSubtitle: { fontSize: 12, color: '#A794D1', marginBottom: 16 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    gap: 12,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  avatarImage: { width: 52, height: 52, borderRadius: 26 },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#8B6FD1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: { color: '#fff', fontWeight: '700', fontSize: 20 },
  profileName: { fontSize: 15, fontWeight: '700', color: '#3A2E5C' },
  profileEmail: { fontSize: 12, color: '#A794D1' },
  badge: { backgroundColor: '#8B6FD1', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  badgeSecondary: { backgroundColor: '#EDE4FA' },
  badgeSecondaryText: { color: '#8B6FD1' },
  storageCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  storageTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  storageLabel: { fontSize: 13, fontWeight: '600', color: '#3A2E5C' },
  storageValue: { fontSize: 12, color: '#A794D1' },
  storageBarBg: { height: 6, backgroundColor: '#EDE4FA', borderRadius: 3, marginBottom: 10 },
  storageBarFill: { height: 6, backgroundColor: '#8B6FD1', borderRadius: 3 },
  storageBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greenDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#4A9B6E' },
  storageSyncText: { fontSize: 11, color: '#A794D1' },
  syncLink: { fontSize: 12, fontWeight: '600', color: '#8B6FD1' },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A794D1',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 4,
  },
  groupCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    marginBottom: 20,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  iconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingTitle: { fontSize: 13, fontWeight: '700', color: '#3A2E5C' },
  settingSubtitle: { fontSize: 11, color: '#A794D1', marginTop: 2 },
  rightBadge: { backgroundColor: '#EDE4FA', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 4 },
  rightBadgeText: { fontSize: 10, fontWeight: '700', color: '#8B6FD1' },
  divider: { height: 1, backgroundColor: '#F3EBFF', marginLeft: 62 },
  logoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    gap: 12,
    marginBottom: 20,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  logoutTitle: { fontSize: 13, fontWeight: '700', color: '#E05C5C' },
  logoutSubtitle: { fontSize: 11, color: '#C98A8A', marginTop: 2 },
  footer: { alignItems: 'center', marginTop: 4 },
  footerText: { fontSize: 11, color: '#B3A6D9', fontWeight: '600' },
  footerTagline: { fontSize: 10, color: '#C6B8E8', marginTop: 4, textAlign: 'center' },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#EDE4FA',
  },
  navItem: { alignItems: 'center', paddingVertical: 4, paddingHorizontal: 8 },
  navLabel: { fontSize: 11, color: '#B3A6D9', marginTop: 4, fontWeight: '500' },
  navLabelActive: { color: '#8B6FD1', fontWeight: '600' },
});