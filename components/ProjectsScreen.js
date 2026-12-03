import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';
import { usePremium, isOverLimit, showLimitAlert } from '../lib/premium';

const COLORS = ['#6C5CE7', '#00B894', '#E17055', '#0984E3', '#FDCB6E', '#C14F8E'];

export default function ProjectsScreen({ onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';
  const { isPremium } = usePremium();

  const tx = en
    ? {
        title: 'Projects',
        empty: 'No projects yet. Tap + to create your first one.',
        mine: 'Owned by you',
        shared: 'Shared with you',
        members: (n) => `${n} member${n === 1 ? '' : 's'}`,
        newTitle: 'New project',
        name: 'Project name',
        create: 'Create',
        cancel: 'Cancel',
        emptyName: 'Please enter a project name',
        failed: 'Failed',
        role: { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' },
        invites: 'Invitations',
        invitedBy: (n) => `Invited by ${n}`,
        accept: 'Accept',
        decline: 'Decline',
      }
    : {
        title: 'Project',
        empty: 'Belum ada project. Ketuk + untuk membuat yang pertama.',
        mine: 'Milikmu',
        shared: 'Dibagikan padamu',
        members: (n) => `${n} anggota`,
        newTitle: 'Project baru',
        name: 'Nama project',
        create: 'Buat',
        cancel: 'Batal',
        emptyName: 'Nama project wajib diisi',
        failed: 'Gagal',
        role: { owner: 'Pemilik', editor: 'Editor', viewer: 'Pembaca' },
        invites: 'Undangan',
        invitedBy: (n) => `Diundang oleh ${n}`,
        accept: 'Terima',
        decline: 'Tolak',
      };

  const [me, setMe] = useState(null);
  const [projects, setProjects] = useState([]);
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setMe(user.id);
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, color, owner_id, created_at, project_members(user_id, role)')
      .order('created_at', { ascending: false });
    if (error) console.warn('Gagal memuat project:', error.message);
    setProjects(data || []);
    const inv = await supabase.rpc('my_pending_invites');
    if (inv.error) console.warn('Gagal memuat undangan:', inv.error.message);
    setInvites(inv.data || []);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Real-time: undangan baru dan perubahan keanggotaan milikku langsung muncul.
  useEffect(() => {
    if (!me) return undefined;
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    const channel = supabase
      .channel(`projects-${me}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_invites', filter: `invited_user_id=eq.${me}` },
        refresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_members', filter: `user_id=eq.${me}` },
        refresh
      )
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [me, load]);

  const mine = projects.filter((p) => p.owner_id === me);
  const shared = projects.filter((p) => p.owner_id !== me);

  function openForm() {
    if (isOverLimit(isPremium, 'projects', mine.length)) {
      showLimitAlert({
        key: 'projects',
        locale,
        onUpgrade: () => onNavigate && onNavigate('SettingsSubscription'),
      });
      return;
    }
    setName('');
    setColor(COLORS[0]);
    setShowForm(true);
  }

  async function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert(tx.failed, tx.emptyName);
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from('projects')
      .insert({ name: trimmed, color, owner_id: me });
    setSaving(false);
    if (error) {
      Alert.alert(tx.failed, error.message);
      return;
    }
    setShowForm(false);
    load();
  }

  async function respond(invite, accept) {
    const { data, error } = await supabase.rpc('respond_invite', {
      p_invite: invite.id,
      p_accept: accept,
    });
    if (error || data !== 'ok') {
      Alert.alert(tx.failed, error?.message || '');
    }
    load();
  }

  function renderCard(p) {
    const memberCount = p.project_members?.length || 1;
    const myRole = p.project_members?.find((m) => m.user_id === me)?.role;
    return (
      <TouchableOpacity
        key={p.id}
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => onNavigate && onNavigate('ProjectDetail', { projectId: p.id })}
      >
        <View style={[styles.dot, { backgroundColor: p.color || T.primary }]}>
          <Ionicons name="folder-open-outline" size={20} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>{p.name}</Text>
          <Text style={styles.cardSub}>
            {tx.members(memberCount)}
            {myRole ? ` · ${tx.role[myRole]}` : ''}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={T.textMuted} />
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Home')} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tx.title}</Text>
        <TouchableOpacity style={styles.addButton} activeOpacity={0.8} onPress={openForm}>
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={T.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.container}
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
          {projects.length === 0 && invites.length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="folder-open-outline" size={48} color={T.border} />
              <Text style={styles.emptyText}>{tx.empty}</Text>
            </View>
          )}

          {invites.length > 0 && <Text style={styles.sectionLabel}>{tx.invites}</Text>}
          {invites.map((inv) => (
            <View key={inv.id} style={styles.card}>
              <View style={[styles.dot, { backgroundColor: inv.project_color || T.primary }]}>
                <Ionicons name="mail-outline" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{inv.project_name}</Text>
                <Text style={styles.cardSub}>
                  {tx.invitedBy(inv.inviter_name)} · {tx.role[inv.role]}
                </Text>
                <View style={styles.inviteButtons}>
                  <TouchableOpacity style={styles.declineBtn} onPress={() => respond(inv, false)} activeOpacity={0.7}>
                    <Text style={styles.declineText}>{tx.decline}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.acceptBtn} onPress={() => respond(inv, true)} activeOpacity={0.85}>
                    <Text style={styles.acceptText}>{tx.accept}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))}

          {mine.length > 0 && <Text style={styles.sectionLabel}>{tx.mine}</Text>}
          {mine.map(renderCard)}

          {shared.length > 0 && <Text style={styles.sectionLabel}>{tx.shared}</Text>}
          {shared.map(renderCard)}
        </ScrollView>
      )}

      <Modal visible={showForm} transparent animationType="slide" onRequestClose={() => setShowForm(false)}>
        <KeyboardAvoidingView
          style={styles.modalWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <Text style={styles.sheetTitle}>{tx.newTitle}</Text>
            <TextInput
              style={styles.input}
              placeholder={tx.name}
              placeholderTextColor={T.textMuted}
              value={name}
              onChangeText={setName}
              autoFocus
            />
            <View style={styles.colorRow}>
              {COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setColor(c)}
                  style={[styles.colorDot, { backgroundColor: c }, color === c && styles.colorDotOn]}
                />
              ))}
            </View>
            <View style={styles.sheetButtons}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowForm(false)} activeOpacity={0.7}>
                <Text style={styles.cancelText}>{tx.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleCreate}
                disabled={saving}
                activeOpacity={0.85}
              >
                {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.saveText}>{tx.create}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },

  container: { paddingHorizontal: 20, paddingBottom: 40 },
  sectionLabel: { fontSize: T.fs(12), fontWeight: '800', color: T.textSecondary, letterSpacing: 0.5, marginTop: 12, marginBottom: 12 },
  emptyState: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  emptyText: { fontSize: T.fs(14), color: T.textSecondary, textAlign: 'center' },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  dot: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: T.fs(16), fontWeight: '700', color: T.textPrimary },
  cardSub: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 3 },

  inviteButtons: { flexDirection: 'row', gap: 10, marginTop: 12 },
  declineBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.pill, backgroundColor: T.bgSubtle },
  declineText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(13) },
  acceptBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADIUS.pill, backgroundColor: T.primary },
  acceptText: { color: '#fff', fontWeight: '700', fontSize: T.fs(13) },

  modalWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  sheetTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary, marginBottom: 16 },
  input: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: T.fs(16),
    color: T.textPrimary,
  },
  colorRow: { flexDirection: 'row', gap: 12, marginTop: 16, marginBottom: 20 },
  colorDot: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: 'transparent' },
  colorDotOn: { borderColor: T.textPrimary },
  sheetButtons: { flexDirection: 'row', gap: 12 },
  cancelBtn: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: RADIUS.md, backgroundColor: T.bgSubtle },
  cancelText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(15) },
  saveBtn: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: RADIUS.md, backgroundColor: T.primary },
  saveText: { color: '#fff', fontWeight: '700', fontSize: T.fs(15) },
});