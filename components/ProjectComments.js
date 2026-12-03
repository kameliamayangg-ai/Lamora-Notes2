import { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

const MENTION_RE = /@([a-z0-9._]+)/gi;

/**
 * Modal komentar untuk satu catatan/tugas di dalam project.
 * props:
 *  visible, onClose
 *  projectId
 *  target    : { type: 'note' | 'task', id, title }
 *  comments  : komentar milik target ini (urut lama -> baru)
 *  members   : [{ user_id, role, username, full_name }]
 *  me        : id pengguna saat ini
 *  isOwner   : apakah pengguna ini pemilik project
 *  onSent    : dipanggil setelah komentar dikirim atau dihapus (muat ulang data)
 *  onUpgrade : dipanggil saat pemilik perlu upgrade ke Premium
 */
export default function ProjectComments({
  visible,
  onClose,
  projectId,
  target,
  comments,
  members,
  me,
  isOwner,
  onSent,
  onUpgrade,
}) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';
  const listRef = useRef(null);

  const tx = en
    ? {
        title: 'Comments',
        empty: 'No comments yet. Start the conversation.',
        placeholder: 'Write a comment, use @ to mention...',
        failed: 'Failed',
        del: 'Delete comment',
        delQ: 'Delete this comment?',
        cancel: 'Cancel',
        confirm: 'Delete',
        close: 'Close',
        premiumTitle: 'Comments need Premium',
        premiumOwner: 'Comments are a Premium feature. Upgrade to keep commenting in your projects.',
        premiumMember: 'Comments are disabled because the project owner is not on Premium.',
        upgrade: 'Upgrade',
        you: 'You',
        unknown: 'Former member',
      }
    : {
        title: 'Komentar',
        empty: 'Belum ada komentar. Mulai percakapan.',
        placeholder: 'Tulis komentar, ketik @ untuk mention...',
        failed: 'Gagal',
        del: 'Hapus komentar',
        delQ: 'Hapus komentar ini?',
        cancel: 'Batal',
        confirm: 'Hapus',
        close: 'Tutup',
        premiumTitle: 'Komentar butuh Premium',
        premiumOwner: 'Komentar adalah fitur Premium. Upgrade untuk terus berkomentar di project-mu.',
        premiumMember: 'Komentar dinonaktifkan karena pemilik project tidak berlangganan Premium.',
        upgrade: 'Upgrade',
        you: 'Kamu',
        unknown: 'Mantan anggota',
      };

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!visible) setText('');
  }, [visible]);

  const byId = Object.fromEntries(members.map((m) => [m.user_id, m]));
  const byUsername = Object.fromEntries(
    members.filter((m) => m.username).map((m) => [m.username.toLowerCase(), m])
  );

  // Saran mention: muncul saat kata terakhir diawali @
  const query = /@([a-z0-9._]*)$/i.exec(text);
  const suggestions = query
    ? members
        .filter((m) => m.username && m.user_id !== me)
        .filter((m) => m.username.toLowerCase().startsWith(query[1].toLowerCase()))
        .slice(0, 5)
    : [];

  function pickSuggestion(m) {
    setText((prev) => prev.replace(/@([a-z0-9._]*)$/i, `@${m.username} `));
  }

  function authorName(c) {
    if (c.user_id === me) return tx.you;
    const m = byId[c.user_id];
    return m?.full_name || m?.username || tx.unknown;
  }

  function renderBody(body, mine) {
    const parts = body.split(/(@[a-z0-9._]+)/gi);
    return (
      <Text style={styles.body}>
        {parts.map((p, i) => {
          const isMention = p.startsWith('@') && byUsername[p.slice(1).toLowerCase()];
          return isMention ? (
            <Text key={i} style={styles.mention}>{p}</Text>
          ) : (
            <Text key={i}>{p}</Text>
          );
        })}
      </Text>
    );
  }

  async function handleSend() {
    const body = text.trim();
    if (!body || sending || !target) return;

    const mentionIds = [];
    for (const match of body.matchAll(MENTION_RE)) {
      const m = byUsername[match[1].toLowerCase()];
      if (m && m.user_id !== me && !mentionIds.includes(m.user_id)) mentionIds.push(m.user_id);
    }

    setSending(true);
    const { error } = await supabase.from('project_comments').insert({
      project_id: projectId,
      target_type: target.type,
      target_id: target.id,
      user_id: me,
      body,
      mentions: mentionIds,
    });
    setSending(false);

    if (error) {
      if (String(error.message).includes('PREMIUM_REQUIRED')) {
        Alert.alert(
          tx.premiumTitle,
          isOwner ? tx.premiumOwner : tx.premiumMember,
          isOwner
            ? [
                { text: tx.cancel, style: 'cancel' },
                { text: tx.upgrade, onPress: onUpgrade },
              ]
            : [{ text: 'OK' }]
        );
      } else {
        Alert.alert(tx.failed, error.message);
      }
      return;
    }
    setText('');
    onSent && onSent();
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 300);
  }

  function confirmDelete(c) {
    Alert.alert(tx.del, tx.delQ, [
      { text: tx.cancel, style: 'cancel' },
      {
        text: tx.confirm,
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('project_comments').delete().eq('id', c.id);
          if (error) Alert.alert(tx.failed, error.message);
          onSent && onSent();
        },
      },
    ]);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{tx.title} ({comments.length})</Text>
              {!!target?.title && <Text style={styles.sheetSub} numberOfLines={1}>{target.title}</Text>}
            </View>
            <TouchableOpacity onPress={onClose} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={24} color={T.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView ref={listRef} style={styles.list} keyboardShouldPersistTaps="handled">
            {comments.length === 0 && <Text style={styles.empty}>{tx.empty}</Text>}
            {comments.map((c) => {
              const mine = c.user_id === me;
              const mentionedMe = (c.mentions || []).includes(me);
              const canDelete = mine || isOwner;
              return (
                <View key={c.id} style={[styles.comment, mentionedMe && styles.commentMentioned]}>
                  <View style={styles.commentHead}>
                    <Text style={styles.author}>{authorName(c)}</Text>
                    <Text style={styles.time}>
                      {new Date(c.created_at).toLocaleString(locale, {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                    {canDelete && (
                      <TouchableOpacity onPress={() => confirmDelete(c)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="trash-outline" size={16} color={T.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                  {renderBody(c.body, mine)}
                </View>
              );
            })}
          </ScrollView>

          {suggestions.length > 0 && (
            <View style={styles.suggestRow}>
              {suggestions.map((m) => (
                <TouchableOpacity key={m.user_id} style={styles.chip} onPress={() => pickSuggestion(m)} activeOpacity={0.8}>
                  <Text style={styles.chipText}>@{m.username}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder={tx.placeholder}
              placeholderTextColor={T.textMuted}
              value={text}
              onChangeText={(v) => setText(v.slice(0, 1000))}
              multiline
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!text.trim() || sending) && { opacity: 0.4 }]}
              onPress={handleSend}
              disabled={!text.trim() || sending}
              activeOpacity={0.8}
            >
              {sending ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="arrow-up" size={20} color="#fff" />}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (T) => ({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 20,
    maxHeight: '85%',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 12 },
  sheetTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  sheetSub: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 2 },

  list: { minHeight: 120, maxHeight: 340 },
  empty: { fontSize: T.fs(13), color: T.textMuted, textAlign: 'center', paddingVertical: 32 },
  comment: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  commentMentioned: { borderColor: T.primary, backgroundColor: T.primarySoft },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  author: { flex: 1, fontSize: T.fs(13), fontWeight: '800', color: T.textPrimary },
  time: { fontSize: T.fs(11), color: T.textMuted },
  body: { fontSize: T.fs(14), color: T.textPrimary, lineHeight: T.fs(20) },
  mention: { color: T.primary, fontWeight: '700' },

  suggestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { backgroundColor: T.primarySoft, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: T.primary, fontWeight: '700', fontSize: T.fs(13) },

  inputBar: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 12 },
  input: {
    flex: 1,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: T.fs(15),
    color: T.textPrimary,
    maxHeight: 100,
  },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.primary, alignItems: 'center', justifyContent: 'center' },
});