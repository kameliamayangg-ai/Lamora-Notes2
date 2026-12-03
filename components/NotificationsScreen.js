import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

const LIMIT = 100;

export default function NotificationsScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'Notifications',
        markAll: 'Mark all as read',
        empty: 'No notifications yet.',
        emptyHint: 'Project invitations and mentions will show up here.',
        invite: (a, p) => `${a} invited you to the project "${p}"`,
        mention: (a, p) => `${a} mentioned you in "${p}"`,
        role: { editor: 'as Editor', viewer: 'as Viewer' },
        now: 'now',
        min: (n) => `${n}m ago`,
        hour: (n) => `${n}h ago`,
        day: (n) => `${n}d ago`,
        del: 'Delete',
        failed: 'Failed',
        loadFail: 'Could not load notifications.',
      }
    : {
        title: 'Notifikasi',
        markAll: 'Tandai semua dibaca',
        empty: 'Belum ada notifikasi.',
        emptyHint: 'Undangan project dan mention akan muncul di sini.',
        invite: (a, p) => `${a} mengundangmu ke project "${p}"`,
        mention: (a, p) => `${a} menyebutmu di "${p}"`,
        role: { editor: 'sebagai Editor', viewer: 'sebagai Pembaca' },
        now: 'baru saja',
        min: (n) => `${n} mnt lalu`,
        hour: (n) => `${n} jam lalu`,
        day: (n) => `${n} hari lalu`,
        del: 'Hapus',
        failed: 'Gagal',
        loadFail: 'Notifikasi gagal dimuat.',
      };

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const goBack = onBack || (() => onNavigate?.('Home'));

  const load = useCallback(async () => {
    setError(false);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const { data, error: err } = await supabase
      .from('notifications')
      .select('id, type, project_id, data, is_read, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(LIMIT);
    if (err) setError(true);
    setItems(data || []);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // notifikasi baru langsung muncul
  useEffect(() => {
    let channel;
    let alive = true;
    let timer;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !alive) return;
      const name = `notif-list-${user.id}-${Math.random().toString(36).slice(2)}`;
      channel = supabase
        .channel(name)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
          () => {
            clearTimeout(timer);
            timer = setTimeout(load, 300);
          }
        )
        .subscribe();
    })();
    return () => {
      alive = false;
      clearTimeout(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [load]);

  const unreadCount = items.filter((n) => !n.is_read).length;

  function ago(iso) {
    const diff = Math.max(0, Date.now() - new Date(iso).getTime());
    const m = Math.floor(diff / 60000);
    if (m < 1) return tx.now;
    if (m < 60) return tx.min(m);
    const h = Math.floor(m / 60);
    if (h < 24) return tx.hour(h);
    const d = Math.floor(h / 24);
    if (d < 7) return tx.day(d);
    return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  async function markRead(ids) {
    setItems((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, is_read: true } : n)));
    const { error: err } = await supabase.rpc('mark_notifications_read', { p_ids: ids });
    if (err) console.warn('Gagal menandai dibaca:', err.message);
  }

  async function markAll() {
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    const { error: err } = await supabase.rpc('mark_all_notifications_read');
    if (err) {
      Alert.alert(tx.failed, err.message);
      load();
    }
  }

  async function remove(n) {
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    const { error: err } = await supabase.from('notifications').delete().eq('id', n.id);
    if (err) {
      Alert.alert(tx.failed, err.message);
      load();
    }
  }

  function open(n) {
    if (!n.is_read) markRead([n.id]);
    if (n.type === 'project_invite') onNavigate && onNavigate('Projects');
    else if (n.project_id) onNavigate && onNavigate('ProjectDetail', { projectId: n.project_id });
  }

  function render(n) {
    const d = n.data || {};
    const isInvite = n.type === 'project_invite';
    const main = isInvite
      ? `${tx.invite(d.actor_name || '?', d.project_name || '')}${d.role && tx.role[d.role] ? ' ' + tx.role[d.role] : ''}`
      : tx.mention(d.actor_name || '?', d.project_name || '');
    return (
      <TouchableOpacity
        key={n.id}
        style={[styles.card, !n.is_read && styles.cardUnread]}
        onPress={() => open(n)}
        activeOpacity={0.85}
      >
        <View style={[styles.iconBox, { backgroundColor: isInvite ? T.primarySoft : T.warningSoft }]}>
          <Ionicons
            name={isInvite ? 'mail-outline' : 'at-outline'}
            size={20}
            color={isInvite ? T.primary : T.warning}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, !n.is_read && { fontWeight: '800' }]} numberOfLines={3}>{main}</Text>
          {!isInvite && !!d.snippet && (
            <Text style={styles.snippet} numberOfLines={2}>{d.snippet}</Text>
          )}
          <Text style={styles.time}>{ago(n.created_at)}</Text>
        </View>
        <View style={styles.side}>
          {!n.is_read && <View style={styles.dot} />}
          <TouchableOpacity onPress={() => remove(n)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={18} color={T.textMuted} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tx.title}</Text>
        <View style={{ width: 40 }} />
      </View>

      {unreadCount > 0 && (
        <TouchableOpacity style={styles.markAll} onPress={markAll} activeOpacity={0.8}>
          <Ionicons name="checkmark-done-outline" size={16} color={T.primary} />
          <Text style={styles.markAllText}>{tx.markAll} ({unreadCount})</Text>
        </TouchableOpacity>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={T.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={T.primary}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        >
          {error && <Text style={styles.warn}>{tx.loadFail}</Text>}
          {items.length === 0 && !error && (
            <View style={styles.emptyBox}>
              <Ionicons name="notifications-outline" size={44} color={T.border} />
              <Text style={styles.emptyTitle}>{tx.empty}</Text>
              <Text style={styles.emptyHint}>{tx.emptyHint}</Text>
            </View>
          )}
          {items.map(render)}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },

  markAll: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', marginRight: 20, marginBottom: 8 },
  markAllText: { fontSize: T.fs(13), fontWeight: '700', color: T.primary },

  container: { paddingHorizontal: 20, paddingTop: 4 },
  warn: { fontSize: T.fs(12), color: T.danger, marginBottom: 10 },
  emptyBox: { alignItems: 'center', paddingVertical: 60, gap: 10 },
  emptyTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  emptyHint: { fontSize: T.fs(13), color: T.textSecondary, textAlign: 'center', paddingHorizontal: 24 },

  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  cardUnread: { borderColor: T.primary, backgroundColor: T.primarySoft },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: T.fs(14), color: T.textPrimary, lineHeight: T.fs(20), fontWeight: '600' },
  snippet: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 4, lineHeight: T.fs(17) },
  time: { fontSize: T.fs(11), color: T.textMuted, marginTop: 6 },
  side: { alignItems: 'center', gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: T.primary },
});