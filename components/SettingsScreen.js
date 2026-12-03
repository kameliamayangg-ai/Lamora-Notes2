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
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import Constants from 'expo-constants';
import { useSettings } from '../lib/settings';
import EditProfileScreen from './EditProfileScreen';
import BottomNav from '../components/ui/BottomNav';
import { useUnreadNotifications } from '../lib/useUnreadNotifications';
const STORAGE_QUOTA_BYTES = 15 * 1024 * 1024 * 1024; // 15 GB

function formatSize(bytes) {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export default function SettingsScreen({ onNavigate, activeTab }) {
  const T = useTheme();
  const t = useT();
  const locale = useLocale();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { settings } = useSettings();
  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const [email, setEmail] = useState('');
  const [profile, setProfile] = useState(null);
  const [usedBytes, setUsedBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState(new Date());
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [subscription, setSubscription] = useState(null);
  const [plan, setPlan] = useState(null);
const unread = useUnreadNotifications();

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
    await loadSubscription(user.id);
    setLoading(false);
  }

  async function loadSubscription(userId) {
    const { data: sub } = await supabase
      .from('user_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    setSubscription(sub || null);

    if (sub?.plan_id) {
      const { data: planData } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('id', sub.plan_id)
        .maybeSingle();
      setPlan(planData || null);
    } else {
      setPlan(null);
    }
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

  function handleLogout() {
    Alert.alert(t('sm.logout'), t('sm.logoutMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('sm.logoutBtn'),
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
  const isPremium =
    !!subscription &&
    subscription.status === 'active' &&
    (!subscription.expires_at || new Date(subscription.expires_at) > new Date());

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.brand}>Lamora</Text>
       <TouchableOpacity
  style={styles.headerIconButton}
  activeOpacity={0.7}
  onPress={() => onNavigate && onNavigate('Notifications')}
>
  <Ionicons name="notifications-outline" size={20} color={T.textPrimary} />
  {unread > 0 && (
    <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: T.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
      <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{unread > 9 ? '9+' : unread}</Text>
    </View>
  )}
</TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>{t('sm.pageTitle')}</Text>
        <Text style={styles.pageSubtitle}>{t('sm.pageSub')}</Text>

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
                <Text style={styles.badgeText}>
                  {isPremium ? t('sm.premiumBadge') : t('sm.freeBadge')}
                </Text>
              </View>
              {isPremium && plan?.name && (
                <View style={[styles.badge, styles.badgeSecondary]}>
                  <Text style={[styles.badgeText, { color: T.primary }]}>{plan.name}</Text>
                </View>
              )}
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={T.textMuted} />
        </TouchableOpacity>

        {/* KARTU PENYIMPANAN */}
        <View style={styles.storageCard}>
          <View style={styles.storageTopRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="cloud-outline" size={20} color={T.primary} />
              <Text style={styles.storageLabel}>{t('sm.storage')}</Text>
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
                {t('sm.synced', { time: lastSynced.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
              </Text>
            </View>
            <TouchableOpacity onPress={handleSync} activeOpacity={0.7} disabled={syncing}>
              {syncing ? (
                <ActivityIndicator size="small" color={T.primary} />
              ) : (
                <Text style={styles.syncLink}>{t('sm.sync')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.sectionLabel}>{t('sm.secPref')}</Text>
        <View style={styles.groupCard}>
          <SettingRow
            icon="person-outline"
            iconBg={T.primarySoft}
            iconColor={T.primary}
            title={t('sm.account')}
            subtitle={t('sm.accountSub')}
            onPress={() => setShowEditProfile(true)}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="diamond-outline"
            iconBg={T.primarySoft}
            iconColor={T.primary}
            title={t('sm.subscription')}
            subtitle={t('sm.subscriptionSub')}
            rightBadge={isPremium ? t('sub.current') : undefined}
            onPress={() => onNavigate && onNavigate('SettingsSubscription')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="notifications-outline"
            iconBg={T.warningSoft}
            iconColor={T.warning}
            title={t('notif.title')}
            subtitle={t('sm.notifSub')}
            rightBadge={
              settings.notif_activity || settings.notif_tasks || settings.notif_recommend || settings.notif_promo
                ? t('sm.on')
                : t('sm.off')
            }
            onPress={() => onNavigate && onNavigate('SettingsNotifications')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="color-palette-outline"
            iconBg={T.infoSoft}
            iconColor={T.info}
            title={t('appearance.title')}
            subtitle={t('sm.appearanceSub')}
            rightBadge={t(`appearance.${['light', 'dark', 'auto'].includes(settings.theme_mode) ? settings.theme_mode : 'light'}`)}
            onPress={() => onNavigate && onNavigate('SettingsAppearance')}
          />
        </View>

        <Text style={styles.sectionLabel}>{t('sm.secSys')}</Text>
        <View style={styles.groupCard}>
          <SettingRow
            icon="download-outline"
            iconBg={T.infoSoft}
            iconColor={T.info}
            title="Export Data"
            subtitle="JSON / Markdown"
            rightBadge={isPremium ? undefined : 'Premium'}
            onPress={() => onNavigate && onNavigate('SettingsExport')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="globe-outline"
            iconBg={T.successSoft}
            iconColor={T.success}
            title={t('lang.title')}
            subtitle={t('sm.langSub')}
            rightBadge={settings.language === 'en' ? 'English' : 'Indonesia'}
            onPress={() => onNavigate && onNavigate('SettingsLanguage')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="help-circle-outline"
            iconBg={T.tint('#E1F4F5')}
            iconColor="#3FA9B0"
            title={t('help.title')}
            subtitle={t('sm.helpSub')}
            onPress={() => onNavigate && onNavigate('SettingsHelp')}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="shield-checkmark-outline"
            iconBg={T.tint('#EFEAF7')}
            iconColor="#8C7FAE"
            title={t('sm.aboutTitle')}
            subtitle={t('about.version', { v: appVersion })}
            onPress={() => onNavigate && onNavigate('SettingsAbout')}
          />
        </View>

        <Text style={styles.sectionLabel}>{t('sm.session')}</Text>
        <TouchableOpacity style={styles.logoutCard} onPress={handleLogout} activeOpacity={0.7}>
          <View style={[styles.iconWrapper, { backgroundColor: T.dangerSoft }]}>
            <Ionicons name="log-out-outline" size={20} color={T.danger} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.logoutTitle}>{t('sm.logout')}</Text>
            <Text style={styles.logoutSubtitle}>{t('sm.logoutSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={T.danger} />
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerText}>{t('sm.footer', { v: appVersion })}</Text>
          <Text style={styles.footerTagline}>{t('sm.tagline')}</Text>
        </View>
      </ScrollView>

      <BottomNav activeTab={activeTab} onNavigate={onNavigate} />
    </View>
  );
}

function SettingRow({ icon, iconBg, iconColor, title, subtitle, rightBadge, onPress }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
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
      <Ionicons name="chevron-forward" size={18} color={T.border} />
    </TouchableOpacity>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  brand: { fontSize: T.fs(20), fontWeight: '800', color: T.primary },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: T.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 20, paddingBottom: 40 },
  pageTitle: { fontSize: T.fs(24), fontWeight: '800', color: T.textPrimary, marginBottom: 4 },
  pageSubtitle: { fontSize: T.fs(14), color: T.textSecondary, marginBottom: 24 },
  
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  avatarImage: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: { color: '#fff', fontWeight: '800', fontSize: T.fs(24) },
  profileName: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  profileEmail: { fontSize: T.fs(14), color: T.textSecondary, marginTop: 2 },
  badge: { backgroundColor: T.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  badgeSecondary: { backgroundColor: T.primarySoft },
  badgeText: { fontSize: T.fs(11), fontWeight: '700', color: '#fff' },
  
  storageCard: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  storageTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  storageLabel: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  storageValue: { fontSize: T.fs(13), color: T.textSecondary, fontWeight: '600' },
  storageBarBg: { height: 8, backgroundColor: T.bgSubtle, borderRadius: 4, marginBottom: 12, overflow: 'hidden' },
  storageBarFill: { height: 8, backgroundColor: T.primary, borderRadius: 4 },
  storageBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: T.success },
  storageSyncText: { fontSize: T.fs(12), color: T.textMuted },
  syncLink: { fontSize: T.fs(13), fontWeight: '700', color: T.primary },
  
  sectionLabel: {
    fontSize: T.fs(12),
    fontWeight: '800',
    color: T.textMuted,
    letterSpacing: 0.5,
    marginBottom: 12,
    marginTop: 8,
  },
  groupCard: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: T.borderSoft,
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
  settingTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  settingSubtitle: { fontSize: T.fs(13), color: T.textSecondary, marginTop: 2 },
  rightBadge: { backgroundColor: T.bgSubtle, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill, marginRight: 8 },
  rightBadgeText: { fontSize: T.fs(11), fontWeight: '700', color: T.textSecondary },
  divider: { height: 1, backgroundColor: T.borderSoft, marginLeft: 72 },
  
  logoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: T.dangerSoft, // Border tipis warna merah
    ...SHADOW.card,
  },
  logoutTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.danger },
  logoutSubtitle: { fontSize: T.fs(13), color: T.textSecondary, marginTop: 2 },
  
  footer: { alignItems: 'center', marginTop: 8 },
  footerText: { fontSize: T.fs(12), color: T.textMuted, fontWeight: '600' },
  footerTagline: { fontSize: T.fs(11), color: T.border, marginTop: 6, textAlign: 'center' },
});