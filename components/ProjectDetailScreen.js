import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';
import { usePremium, isOverLimit, showLimitAlert } from '../lib/premium';
import ProjectComments from './ProjectComments';

const stripHtml = (html) => (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export default function ProjectDetailScreen({ projectId, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';
  const { isPremium } = usePremium();

  const tx = en
    ? {
        notes: 'Notes',
        tasks: 'Tasks',
        members: (n) => `${n} member${n === 1 ? '' : 's'}`,
        role: { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' },
        newNote: 'Add a note title...',
        newTask: 'Add a task...',
        emptyNotes: 'No notes in this project yet.',
        emptyTasks: 'No tasks in this project yet.',
        untitled: 'Untitled',
        failed: 'Failed',
        viewerOnly: 'You can only view this project.',
        leave: 'Leave project',
        leaveQ: 'Leave this project? You will lose access to its notes and tasks.',
        del: 'Delete project',
        delQ: 'Delete this project? Its notes and tasks are kept but removed from the project.',
        confirm: 'Confirm',
        cancel: 'Cancel',
        notFound: 'Project not found or you no longer have access.',
        membersTitle: 'Members',
        pendingTitle: 'Pending invitations',
        cancelInvite: 'Cancel invitation',
        roleFail: 'Could not change the role.',
        inviteTitle: 'Invite by username',
        usernamePh: 'username',
        sendInvite: 'Send invite',
        close: 'Close',
        remove: 'Remove',
        removeQ: (n) => `Remove ${n} from this project?`,
        invited: 'Invitation sent.',
        premiumOnly: 'Sharing a project is a Premium feature.',
        upgrade: 'Upgrade',
        err: {
          not_found: 'No user with that username.',
          self: 'You cannot invite yourself.',
          already_member: 'That user is already a member.',
          already_invited: 'That user already has a pending invitation.',
          forbidden: 'Only the owner can invite people.',
          bad_role: 'Invalid role.',
        },
      }
    : {
        notes: 'Catatan',
        tasks: 'Tugas',
        members: (n) => `${n} anggota`,
        role: { owner: 'Pemilik', editor: 'Editor', viewer: 'Pembaca' },
        newNote: 'Tambah judul catatan...',
        newTask: 'Tambah tugas...',
        emptyNotes: 'Belum ada catatan di project ini.',
        emptyTasks: 'Belum ada tugas di project ini.',
        untitled: 'Tanpa judul',
        failed: 'Gagal',
        viewerOnly: 'Kamu hanya bisa melihat project ini.',
        leave: 'Keluar dari project',
        leaveQ: 'Keluar dari project ini? Kamu akan kehilangan akses ke catatan dan tugasnya.',
        del: 'Hapus project',
        delQ: 'Hapus project ini? Catatan dan tugasnya tidak ikut terhapus, hanya dilepas dari project.',
        confirm: 'Ya',
        cancel: 'Batal',
        notFound: 'Project tidak ditemukan atau kamu sudah tidak punya akses.',
        membersTitle: 'Anggota',
        pendingTitle: 'Undangan menunggu',
        cancelInvite: 'Batalkan undangan',
        roleFail: 'Peran gagal diubah.',
        inviteTitle: 'Undang lewat username',
        usernamePh: 'username',
        sendInvite: 'Kirim undangan',
        close: 'Tutup',
        remove: 'Keluarkan',
        removeQ: (n) => `Keluarkan ${n} dari project ini?`,
        invited: 'Undangan terkirim.',
        premiumOnly: 'Berbagi project adalah fitur Premium.',
        upgrade: 'Upgrade',
        err: {
          not_found: 'Tidak ada pengguna dengan username itu.',
          self: 'Kamu tidak bisa mengundang dirimu sendiri.',
          already_member: 'Pengguna itu sudah menjadi anggota.',
          already_invited: 'Pengguna itu sudah punya undangan yang menunggu.',
          forbidden: 'Hanya pemilik yang bisa mengundang.',
          bad_role: 'Peran tidak valid.',
        },
      };

  const [me, setMe] = useState(null);
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [notes, setNotes] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [tab, setTab] = useState('notes');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [comments, setComments] = useState([]);
  const [pending, setPending] = useState([]); // undangan menunggu (khusus owner)
  const [commentTarget, setCommentTarget] = useState(null); // { type, id, title }
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('editor');
  const [inviting, setInviting] = useState(false);

  const load = useCallback(async () => {
    if (!projectId) return;
    const { data: { user } } = await supabase.auth.getUser();
    setMe(user?.id || null);
    const [p, n, t, m, c] = await Promise.all([
      supabase.from('projects').select('id, name, color, owner_id').eq('id', projectId).maybeSingle(),
      supabase
        .from('notes')
        .select('id, title, content, updated_at')
        .eq('project_id', projectId)
        .order('updated_at', { ascending: false }),
      supabase
        .from('tasks')
        .select('id, title, is_done')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false }),
      supabase.rpc('project_member_profiles', { p_project: projectId }),
      supabase
        .from('project_comments')
        .select('id, target_type, target_id, user_id, body, mentions, created_at')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true }),
    ]);
    setProject(p.data || null);
    setNotes(n.data || []);
    setTasks(t.data || []);
    setMembers(m.data || []);
    const mine = (m.data || []).find((x) => x.user_id === user?.id);
    if (mine?.role === 'owner') {
      const pi = await supabase.rpc('project_pending_invites', { p_project: projectId });
      setPending(pi.error ? [] : pi.data || []);
    } else {
      setPending([]);
    }
    setComments(c.data || []);
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  // Real-time: perubahan dari anggota lain langsung memuat ulang data project.
  useEffect(() => {
    if (!projectId) return undefined;
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    let channel = supabase.channel(`project-${projectId}`);
    ['notes', 'tasks'].forEach((table) => {
      const filter = `project_id=eq.${projectId}`;
      channel = channel
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter }, refresh)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter }, refresh)
        // Event DELETE tidak bisa difilter, jadi dipasang tanpa filter
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, refresh);
    });
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'project_members', filter: `project_id=eq.${projectId}` },
      refresh
    );
    channel = channel
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'project_comments', filter: `project_id=eq.${projectId}` },
        refresh
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'project_comments' }, refresh);
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'project_invites', filter: `project_id=eq.${projectId}` },
      refresh
    );
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [projectId, load]);

  const myRole = members.find((m) => m.user_id === me)?.role;
  const canEdit = myRole === 'owner' || myRole === 'editor';
  const isOwner = myRole === 'owner';
  const back = () => onNavigate && onNavigate('Projects');

  async function handleAdd() {
    const value = text.trim();
    if (!value || adding || !canEdit) return;
    setAdding(true);
    try {
      if (tab === 'notes') {
        if (!isPremium) {
          const { count } = await supabase
            .from('notes')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', me);
          if (isOverLimit(isPremium, 'notes', count || 0)) {
            showLimitAlert({
              key: 'notes',
              locale,
              onUpgrade: () => onNavigate && onNavigate('SettingsSubscription'),
            });
            return;
          }
        }
        const now = new Date().toISOString();
        const { error } = await supabase.from('notes').insert({
          user_id: me,
          project_id: projectId,
          title: value,
          content: '',
          checklist: [],
          is_pinned: false,
          created_at: now,
          updated_at: now,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('tasks').insert({
          user_id: me,
          project_id: projectId,
          title: value,
          is_done: false,
        });
        if (error) throw error;
      }
      setText('');
      await load();
    } catch (e) {
      Alert.alert(tx.failed, e?.message || '');
    } finally {
      setAdding(false);
    }
  }

  async function toggleTask(task) {
    if (!canEdit) return;
    const next = !task.is_done;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, is_done: next } : t)));
    const { error } = await supabase.from('tasks').update({ is_done: next }).eq('id', task.id);
    if (error) {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, is_done: !next } : t)));
      Alert.alert(tx.failed, error.message);
    }
  }

  async function handleInvite() {
    const username = inviteName.trim();
    if (!username || inviting) return;
    setInviting(true);
    const { data, error } = await supabase.rpc('invite_to_project', {
      p_project: projectId,
      p_username: username,
      p_role: inviteRole,
    });
    setInviting(false);
    if (error) {
      Alert.alert(tx.failed, error.message);
      return;
    }
    if (data === 'ok') {
      setInviteName('');
      Alert.alert(tx.invited);
    } else if (data === 'not_premium') {
      Alert.alert(tx.premiumOnly, '', [
        { text: tx.cancel, style: 'cancel' },
        {
          text: tx.upgrade,
          onPress: () => {
            setShowMembers(false);
            onNavigate && onNavigate('SettingsSubscription');
          },
        },
      ]);
    } else {
      Alert.alert(tx.failed, tx.err[data] || data);
    }
  }

  async function changeRole(m) {
    const next = m.role === 'editor' ? 'viewer' : 'editor';
    const { data, error } = await supabase.rpc('set_member_role', {
      p_project: projectId,
      p_user: m.user_id,
      p_role: next,
    });
    if (error || data !== 'ok') {
      Alert.alert(tx.failed, error?.message || tx.roleFail);
      return;
    }
    load();
  }

  function confirmCancelInvite(inv) {
    const label = inv.full_name || inv.username || '';
    Alert.alert(tx.cancelInvite, label, [
      { text: tx.cancel, style: 'cancel' },
      {
        text: tx.confirm,
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('project_invites').delete().eq('id', inv.id);
          if (error) Alert.alert(tx.failed, error.message);
          load();
        },
      },
    ]);
  }

  function confirmRemoveMember(m) {
    const label = m.full_name || m.username || '';
    Alert.alert(tx.remove, tx.removeQ(label), [
      { text: tx.cancel, style: 'cancel' },
      {
        text: tx.confirm,
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase
            .from('project_members')
            .delete()
            .eq('project_id', projectId)
            .eq('user_id', m.user_id);
          if (error) Alert.alert(tx.failed, error.message);
          load();
        },
      },
    ]);
  }

  function confirmLeaveOrDelete() {
    Alert.alert(isOwner ? tx.del : tx.leave, isOwner ? tx.delQ : tx.leaveQ, [
      { text: tx.cancel, style: 'cancel' },
      {
        text: tx.confirm,
        style: 'destructive',
        onPress: async () => {
          const { error } = isOwner
            ? await supabase.from('projects').delete().eq('id', projectId)
            : await supabase.from('project_members').delete().eq('project_id', projectId).eq('user_id', me);
          if (error) {
            Alert.alert(tx.failed, error.message);
            return;
          }
          back();
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={T.primary} />
      </View>
    );
  }

  if (!project) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={back} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
          </TouchableOpacity>
          <View style={{ width: 40 }} />
        </View>
        <Text style={styles.emptyText}>{tx.notFound}</Text>
      </View>
    );
  }

  const countOf = (type, id) => comments.filter((c) => c.target_type === type && c.target_id === id).length;
  const threadOf = (target) =>
    target ? comments.filter((c) => c.target_type === target.type && c.target_id === target.id) : [];
  const list = tab === 'notes' ? notes : tasks;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: T.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={back} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>{project.name}</Text>
            <Text style={styles.headerSub}>
              {tx.members(members.length)}
              {myRole ? ` · ${tx.role[myRole]}` : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity onPress={() => setShowMembers(true)} activeOpacity={0.7} style={styles.iconButton}>
              <Ionicons name="people-outline" size={20} color={T.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={confirmLeaveOrDelete} activeOpacity={0.7} style={styles.iconButton}>
              <Ionicons name={isOwner ? 'trash-outline' : 'exit-outline'} size={20} color={T.danger} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.tabs}>
          {['notes', 'tasks'].map((k) => (
            <TouchableOpacity
              key={k}
              style={[styles.tab, tab === k && { backgroundColor: project.color || T.primary }]}
              onPress={() => setTab(k)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, tab === k && { color: '#fff' }]}>
                {k === 'notes' ? `${tx.notes} (${notes.length})` : `${tx.tasks} (${tasks.length})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {list.length === 0 && (
            <Text style={styles.emptyText}>{tab === 'notes' ? tx.emptyNotes : tx.emptyTasks}</Text>
          )}

          {tab === 'notes' &&
            notes.map((n) => (
              <View key={n.id} style={styles.card}>
                <Text style={styles.cardTitle} numberOfLines={1}>{n.title || tx.untitled}</Text>
                {!!stripHtml(n.content) && (
                  <Text style={styles.cardSnippet} numberOfLines={2}>{stripHtml(n.content)}</Text>
                )}
                <TouchableOpacity
                  style={styles.commentBtn}
                  onPress={() => setCommentTarget({ type: 'note', id: n.id, title: n.title || tx.untitled })}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chatbubble-outline" size={16} color={T.primary} />
                  <Text style={styles.commentBtnText}>{countOf('note', n.id)}</Text>
                </TouchableOpacity>
              </View>
            ))}

          {tab === 'tasks' &&
            tasks.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.card, styles.taskRow]}
                onPress={() => toggleTask(t)}
                activeOpacity={canEdit ? 0.7 : 1}
              >
                <Ionicons
                  name={t.is_done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={t.is_done ? T.success : T.textMuted}
                />
                <Text style={[styles.cardTitle, { flex: 1 }, t.is_done && styles.done]} numberOfLines={2}>
                  {t.title}
                </Text>
                <TouchableOpacity
                  style={[styles.commentBtn, { marginTop: 0 }]}
                  onPress={() => setCommentTarget({ type: 'task', id: t.id, title: t.title })}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="chatbubble-outline" size={16} color={T.primary} />
                  <Text style={styles.commentBtnText}>{countOf('task', t.id)}</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            ))}
        </ScrollView>

        {canEdit ? (
          <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <TextInput
              style={styles.input}
              placeholder={tab === 'notes' ? tx.newNote : tx.newTask}
              placeholderTextColor={T.textMuted}
              value={text}
              onChangeText={setText}
              onSubmitEditing={handleAdd}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!text.trim() || adding) && { opacity: 0.4 }]}
              onPress={handleAdd}
              disabled={!text.trim() || adding}
              activeOpacity={0.8}
            >
              {adding ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="add" size={22} color="#fff" />}
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={[styles.viewerNote, { paddingBottom: Math.max(insets.bottom, 12) }]}>{tx.viewerOnly}</Text>
        )}

        <ProjectComments
          visible={!!commentTarget}
          onClose={() => setCommentTarget(null)}
          projectId={projectId}
          target={commentTarget}
          comments={threadOf(commentTarget)}
          members={members}
          me={me}
          isOwner={isOwner}
          onSent={load}
          onUpgrade={() => {
            setCommentTarget(null);
            onNavigate && onNavigate('SettingsSubscription');
          }}
        />

        <Modal visible={showMembers} transparent animationType="slide" onRequestClose={() => setShowMembers(false)}>
          <KeyboardAvoidingView style={styles.modalWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
              <Text style={styles.sheetTitle}>{tx.membersTitle} ({members.length})</Text>
              <ScrollView style={{ maxHeight: 240 }} keyboardShouldPersistTaps="handled">
                {members.map((m) => (
                  <View key={m.user_id} style={styles.memberRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {(m.full_name || m.username || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {m.full_name || m.username || '-'}
                      </Text>
                      <Text style={styles.memberSub}>
                        {m.username ? `@${m.username} · ` : ''}{tx.role[m.role]}
                      </Text>
                    </View>
                    {isOwner && m.role !== 'owner' && (
                      <TouchableOpacity style={styles.rolePill} onPress={() => changeRole(m)} activeOpacity={0.7}>
                        <Text style={styles.rolePillText}>{tx.role[m.role]}</Text>
                        <Ionicons name="swap-horizontal" size={14} color={T.primary} />
                      </TouchableOpacity>
                    )}
                    {isOwner && m.role !== 'owner' && (
                      <TouchableOpacity onPress={() => confirmRemoveMember(m)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="close-circle-outline" size={22} color={T.danger} />
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </ScrollView>

              {isOwner && pending.length > 0 && (
                <>
                  <Text style={[styles.sheetTitle, { fontSize: T.fs(15), marginTop: 14 }]}>
                    {tx.pendingTitle} ({pending.length})
                  </Text>
                  {pending.map((inv) => (
                    <View key={inv.id} style={styles.memberRow}>
                      <View style={[styles.avatar, { backgroundColor: T.textMuted }]}>
                        <Ionicons name="mail-outline" size={18} color="#fff" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {inv.full_name || inv.username || '-'}
                        </Text>
                        <Text style={styles.memberSub}>
                          {inv.username ? `@${inv.username} · ` : ''}{tx.role[inv.role]}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => confirmCancelInvite(inv)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="close-circle-outline" size={22} color={T.danger} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </>
              )}

              {isOwner && (
                <>
                  <Text style={[styles.sheetTitle, { fontSize: T.fs(15), marginTop: 18 }]}>{tx.inviteTitle}</Text>
                  <View style={styles.inviteRow}>
                    <Text style={styles.at}>@</Text>
                    <TextInput
                      style={styles.inviteInput}
                      placeholder={tx.usernamePh}
                      placeholderTextColor={T.textMuted}
                      value={inviteName}
                      onChangeText={(v) => setInviteName(v.replace(/[^a-z0-9._]/gi, ''))}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                  <View style={styles.roleRow}>
                    {['editor', 'viewer'].map((r) => (
                      <TouchableOpacity
                        key={r}
                        style={[styles.roleChip, inviteRole === r && styles.roleChipOn]}
                        onPress={() => setInviteRole(r)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.roleChipText, inviteRole === r && { color: '#fff' }]}>{tx.role[r]}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity
                    style={[styles.inviteBtn, (!inviteName.trim() || inviting) && { opacity: 0.5 }]}
                    onPress={handleInvite}
                    disabled={!inviteName.trim() || inviting}
                    activeOpacity={0.85}
                  >
                    {inviting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.inviteBtnText}>{tx.sendInvite}</Text>}
                  </TouchableOpacity>
                </>
              )}

              <TouchableOpacity style={styles.closeBtn} onPress={() => setShowMembers(false)} activeOpacity={0.7}>
                <Text style={styles.closeText}>{tx.close}</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerCenter: { flex: 1, alignItems: 'center', marginHorizontal: 12 },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  headerSub: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 2 },

  tabs: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 12 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: RADIUS.pill, backgroundColor: T.bgSubtle },
  tabText: { fontSize: T.fs(13), fontWeight: '700', color: T.textSecondary },

  container: { paddingHorizontal: 20, paddingBottom: 20 },
  emptyText: { fontSize: T.fs(14), color: T.textSecondary, textAlign: 'center', marginTop: 40, paddingHorizontal: 20 },

  card: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  cardSnippet: { fontSize: T.fs(13), color: T.textSecondary, marginTop: 6, lineHeight: T.fs(19) },
  done: { textDecorationLine: 'line-through', color: T.textMuted },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.borderSoft,
  },
  input: {
    flex: 1,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: T.fs(15),
    color: T.textPrimary,
  },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.primary, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  modalWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: T.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  sheetTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary, marginBottom: 12 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: T.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: T.fs(15) },
  memberName: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  memberSub: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 2 },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.bgSubtle, borderRadius: RADIUS.md, borderWidth: 1, borderColor: T.borderSoft, paddingHorizontal: 16, paddingVertical: 12 },
  at: { fontSize: T.fs(15), color: T.primary, fontWeight: '700' },
  inviteInput: { flex: 1, fontSize: T.fs(15), color: T.textPrimary },
  roleRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  roleChip: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: RADIUS.pill, backgroundColor: T.bgSubtle },
  roleChipOn: { backgroundColor: T.primary },
  roleChipText: { fontSize: T.fs(13), fontWeight: '700', color: T.textSecondary },
  inviteBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 14, borderRadius: RADIUS.md, backgroundColor: T.primary },
  inviteBtnText: { color: '#fff', fontWeight: '700', fontSize: T.fs(15) },
  closeBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 12 },
  closeText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(14) },
  commentBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 10 },
  commentBtnText: { fontSize: T.fs(12), fontWeight: '700', color: T.primary },
  rolePill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: T.primarySoft, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5, marginRight: 8 },
  rolePillText: { fontSize: T.fs(12), fontWeight: '700', color: T.primary },
  viewerNote: { textAlign: 'center', fontSize: T.fs(13), color: T.textMuted, paddingTop: 12, backgroundColor: T.surface },
});