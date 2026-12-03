import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { transcribeAudio } from '../lib/ai';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT } from '../lib/i18n';
import PremiumGate from './ui/PremiumGate';

const BUCKET_MARKER = '/note-media/';

/** Ambil semua src dari tag <audio> di isi catatan (HTML). */
function extractAudioUrls(html) {
  if (!html) return [];
  const urls = [];
  const re = /<audio[^>]*src=["']([^"']+)["'][^>]*>/g;
  let m;
  while ((m = re.exec(html)) !== null) urls.push(m[1]);
  return urls;
}

/** URL publik Storage -> path di bucket (mis. "<user_id>/1733-voice-1733.m4a"). */
function pathFromUrl(url) {
  const i = url.indexOf(BUCKET_MARKER);
  if (i === -1) return null;
  try {
    return decodeURIComponent(url.slice(i + BUCKET_MARKER.length).split('?')[0]);
  } catch {
    return null;
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatDuration(sec) {
  const n = Math.round(Number(sec) || 0);
  if (!n) return '';
  const m = Math.floor(n / 60);
  const s = String(n % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/* ------------------------------------------------------------------ */
/* ISI LAYAR (hanya dimuat untuk pengguna Premium)                     */
/* ------------------------------------------------------------------ */

function TranscriptsContent({ onNavigate }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState({}); // { [path]: true } saat sedang mentranskripsikan
  const [openPath, setOpenPath] = useState(null); // kartu yang teksnya sedang dibuka penuh

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    const [notesRes, trRes] = await Promise.all([
      supabase
        .from('notes')
        .select('id, title, updated_at')
        .eq('user_id', user.id)
        .ilike('content', '%<audio%')
        .order('updated_at', { ascending: false })
        .limit(200),
      supabase
        .from('transcripts')
        .select('id, note_id, audio_path, text, duration_seconds, created_at')
        .eq('user_id', user.id),
    ]);

    if (notesRes.error || trRes.error) {
      console.warn('Gagal memuat transkrip:', notesRes.error?.message || trRes.error?.message);
      setLoadError(true);
      setLoading(false);
      return;
    }
    setLoadError(false);

    // Isi catatan diambil terpisah per kebutuhan agar daftar ringan
    const ids = (notesRes.data || []).map((n) => n.id);
    let contentById = {};
    if (ids.length > 0) {
      const { data: contents } = await supabase.from('notes').select('id, content').in('id', ids);
      contentById = Object.fromEntries((contents || []).map((c) => [c.id, c.content]));
    }

    const trByPath = new Map((trRes.data || []).map((r) => [r.audio_path, r]));
    const rows = [];
    for (const n of notesRes.data || []) {
      extractAudioUrls(contentById[n.id]).forEach((url, i) => {
        const path = pathFromUrl(url);
        if (!path) return;
        rows.push({
          key: `${n.id}-${i}`,
          noteId: n.id,
          noteTitle: n.title,
          index: i,
          path,
          transcript: trByPath.get(path) || null,
        });
      });
    }
    setItems(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function handleTranscribe(item) {
    if (busy[item.path]) return;
    setBusy((b) => ({ ...b, [item.path]: true }));
    try {
      const tr = await transcribeAudio(item.path, { noteId: item.noteId });
      setItems((prev) => prev.map((it) => (it.path === item.path ? { ...it, transcript: tr } : it)));
      setOpenPath(item.path);
    } catch (e) {
      if (e?.premium) {
        Alert.alert(t('home.transcript'), t('transcripts.premiumOnly'));
      } else {
        Alert.alert(t('transcripts.failTitle'), e?.message || '');
      }
    } finally {
      setBusy((b) => {
        const next = { ...b };
        delete next[item.path];
        return next;
      });
    }
  }

  function handleShare(item) {
    Share.share({ message: item.transcript.text }).catch(() => {});
  }

  function handleAddToNote(item) {
    Alert.alert(t('transcripts.addConfirmTitle'), t('transcripts.addConfirmMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('transcripts.addToNote'),
        onPress: async () => {
          // Ambil isi terbaru dulu supaya perubahan terakhir di catatan tidak tertimpa
          const { data: note, error: readErr } = await supabase
            .from('notes')
            .select('content')
            .eq('id', item.noteId)
            .single();
          if (readErr) {
            Alert.alert(t('common.failed'), readErr.message);
            return;
          }
          const safe = escapeHtml(item.transcript.text).replace(/\n/g, '<br>');
          const next = `${note?.content || ''}<p>${safe}</p>`;
          const { error } = await supabase
            .from('notes')
            .update({ content: next, updated_at: new Date().toISOString() })
            .eq('id', item.noteId);
          if (error) {
            Alert.alert(t('common.failed'), error.message);
            return;
          }
          Alert.alert(t('home.transcript'), t('transcripts.added'));
        },
      },
    ]);
  }

  function handleDelete(item) {
    if (!item.transcript?.id) return;
    Alert.alert(t('transcripts.deleteTitle'), t('transcripts.deleteMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('transcripts').delete().eq('id', item.transcript.id);
          if (error) {
            Alert.alert(t('common.failed'), error.message);
            return;
          }
          setItems((prev) => prev.map((it) => (it.path === item.path ? { ...it, transcript: null } : it)));
          if (openPath === item.path) setOpenPath(null);
        },
      },
    ]);
  }

  function renderItem({ item }) {
    const tr = item.transcript;
    const isBusy = !!busy[item.path];
    const isOpen = openPath === item.path;
    const dur = tr ? formatDuration(tr.duration_seconds) : '';

    return (
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={styles.iconWrap}>
            <Ionicons name="mic" size={20} color={T.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.noteTitle} numberOfLines={1}>
              {item.noteTitle || t('note.untitled')}
            </Text>
            <Text style={styles.voiceLabel}>
              {t('note.voice', { n: item.index + 1 })}
              {dur ? `  •  ${dur}` : ''}
            </Text>
          </View>

          {isBusy ? (
            <View style={styles.busyWrap}>
              <ActivityIndicator size="small" color={T.primary} />
              <Text style={styles.busyText}>{t('transcripts.processing')}</Text>
            </View>
          ) : !tr ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => handleTranscribe(item)} activeOpacity={0.8}>
              <Text style={styles.primaryBtnText}>{t('transcripts.transcribe')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {tr && (
          <>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setOpenPath(isOpen ? null : item.path)}
              style={styles.textBox}
            >
              <Text style={styles.transcriptText} numberOfLines={isOpen ? undefined : 3}>
                {tr.text}
              </Text>
            </TouchableOpacity>

            {isOpen && (
              <View style={styles.actionsRow}>
                <TouchableOpacity style={styles.actionBtn} onPress={() => handleShare(item)} activeOpacity={0.7}>
                  <Ionicons name="share-outline" size={18} color={T.primary} />
                  <Text style={styles.actionText}>{t('transcripts.share')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionBtn} onPress={() => handleAddToNote(item)} activeOpacity={0.7}>
                  <Ionicons name="document-text-outline" size={18} color={T.primary} />
                  <Text style={styles.actionText}>{t('transcripts.addToNote')}</Text>
                </TouchableOpacity>
                {!!tr.id && (
                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleDelete(item)} activeOpacity={0.7}>
                    <Ionicons name="trash-outline" size={18} color={T.danger} />
                    <Text style={[styles.actionText, { color: T.danger }]}>{t('common.delete')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          onPress={() => onNavigate && onNavigate('Home')}
          activeOpacity={0.7}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{t('home.transcript')}</Text>
          <Text style={styles.headerSubtitle}>{t('transcripts.subtitle')}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={T.primary} />
        </View>
      ) : loadError ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>{t('transcripts.loadFail')}</Text>
          <TouchableOpacity style={[styles.primaryBtn, { marginTop: 14 }]} onPress={onRefresh} activeOpacity={0.8}>
            <Text style={styles.primaryBtnText}>{t('help.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => it.key}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.primary} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="mic-off-outline" size={40} color={T.textMuted} />
              <Text style={[styles.emptyText, { marginTop: 12 }]}>{t('transcripts.empty')}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* LAYAR (dibungkus PremiumGate)                                       */
/* ------------------------------------------------------------------ */

export default function TranscriptsScreen({ onNavigate }) {
  const t = useT();
  return (
    <PremiumGate
      fullScreen
      feature={t('home.transcript')}
      description={t('transcripts.gateDesc')}
      onBack={() => onNavigate && onNavigate('Home')}
      onNavigate={onNavigate}
    >
      <TranscriptsContent onNavigate={onNavigate} />
    </PremiumGate>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bgSubtle },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.borderSoft,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerCenter: { alignItems: 'center', flex: 1 },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  headerSubtitle: { fontSize: T.fs(12), color: T.primary, fontWeight: '600', marginTop: 2 },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyText: { fontSize: T.fs(14), color: T.textSecondary, textAlign: 'center', lineHeight: T.fs(21) },

  list: { padding: 20, flexGrow: 1 },
  card: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: T.borderSoft,
    padding: 16,
    marginBottom: 14,
    ...SHADOW.card,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: T.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteTitle: { fontSize: T.fs(15), fontWeight: '800', color: T.textPrimary },
  voiceLabel: { fontSize: T.fs(12.5), color: T.textSecondary, marginTop: 2 },

  primaryBtn: {
    backgroundColor: T.primary,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  primaryBtnText: { color: '#fff', fontSize: T.fs(12.5), fontWeight: '700' },
  busyWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  busyText: { fontSize: T.fs(12), color: T.textSecondary },

  textBox: {
    marginTop: 14,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  transcriptText: { fontSize: T.fs(14.5), color: T.textPrimary, lineHeight: T.fs(22) },

  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionText: { fontSize: T.fs(12.5), fontWeight: '700', color: T.primary },
});