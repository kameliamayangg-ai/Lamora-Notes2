import { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { generateInsights, findRelatedNotes, stripHtml } from '../lib/aiNotes';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

const PALETTE = ['#6C5CE7', '#00B894', '#E17055', '#0984E3', '#C14F8E'];

export default function AIInsightsScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'AI Insights',
        tabThemes: 'Themes',
        tabRelated: 'Related notes',
        themesIntro: 'AI reads your 40 most recent notes, finds recurring themes, and suggests next steps.',
        generate: 'Analyze my notes',
        regenerate: 'Analyze again',
        analyzing: 'AI is reading your notes...',
        suggestions: 'Suggestions',
        tooFew: 'You need at least 3 notes for insights.',
        noThemes: 'AI could not find clear themes yet.',
        relatedIntro: 'Pick a note and AI will find other notes that connect to it.',
        finding: 'Finding connections...',
        noRelated: 'No clearly related notes found.',
        relatedTo: 'Related to',
        untitled: 'Untitled',
        failed: 'Failed',
        errMsg: 'The analysis failed. Please try again.',
        premiumTitle: 'Premium feature',
        premiumMsg: 'AI Insights is available on Premium.',
        upgrade: 'Upgrade',
        cancel: 'Cancel',
        notes: (n) => `${n} note${n === 1 ? '' : 's'}`,
        back: 'Pick another note',
      }
    : {
        title: 'AI Insights',
        tabThemes: 'Tema',
        tabRelated: 'Catatan terkait',
        themesIntro: 'AI membaca 40 catatan terbarumu, mencari tema yang berulang, lalu memberi saran langkah berikutnya.',
        generate: 'Analisis catatanku',
        regenerate: 'Analisis ulang',
        analyzing: 'AI sedang membaca catatanmu...',
        suggestions: 'Saran',
        tooFew: 'Kamu butuh minimal 3 catatan untuk mendapat insight.',
        noThemes: 'AI belum menemukan tema yang jelas.',
        relatedIntro: 'Pilih satu catatan, AI akan mencari catatan lain yang berhubungan.',
        finding: 'Mencari koneksi...',
        noRelated: 'Tidak ada catatan yang jelas berhubungan.',
        relatedTo: 'Terkait dengan',
        untitled: 'Tanpa judul',
        failed: 'Gagal',
        errMsg: 'Analisis gagal. Coba lagi.',
        premiumTitle: 'Fitur Premium',
        premiumMsg: 'AI Insights tersedia untuk Premium.',
        upgrade: 'Upgrade',
        cancel: 'Batal',
        notes: (n) => `${n} catatan`,
        back: 'Pilih catatan lain',
      };

  const [tab, setTab] = useState('themes'); // 'themes' | 'related'
  const [notes, setNotes] = useState([]);
  const [loadingNotes, setLoadingNotes] = useState(true);

  const [busy, setBusy] = useState(false);
  const [insights, setInsights] = useState(null);

  const [target, setTarget] = useState(null);
  const [related, setRelated] = useState(null);

  const goBack = onBack || (() => onNavigate?.('Home'));

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoadingNotes(false);
        return;
      }
      const { data } = await supabase
        .from('notes')
        .select('id, title, content, tag, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(200);
      setNotes(data || []);
      setLoadingNotes(false);
    })();
  }, []);

  function handleError(e) {
    if (e?.premium || e?.quota) {
      Alert.alert(tx.premiumTitle, tx.premiumMsg, [
        { text: tx.cancel, style: 'cancel' },
        { text: tx.upgrade, onPress: () => onNavigate && onNavigate('SettingsSubscription') },
      ]);
    } else {
      Alert.alert(tx.failed, tx.errMsg);
    }
  }

  async function runInsights() {
    if (busy) return;
    setBusy(true);
    try {
      setInsights(await generateInsights(notes));
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }

  async function runRelated(note) {
    if (busy) return;
    setTarget(note);
    setRelated(null);
    setBusy(true);
    try {
      setRelated(await findRelatedNotes(note, notes));
    } catch (e) {
      setTarget(null);
      handleError(e);
    } finally {
      setBusy(false);
    }
  }

  function renderThemes() {
    return (
      <>
        {!insights && !busy && <Text style={styles.intro}>{tx.themesIntro}</Text>}

        {busy && (
          <View style={styles.busyBox}>
            <ActivityIndicator color={T.primary} />
            <Text style={styles.busyText}>{tx.analyzing}</Text>
          </View>
        )}

        {!busy && insights && insights.count < 3 && <Text style={styles.empty}>{tx.tooFew}</Text>}
        {!busy && insights && insights.count >= 3 && insights.themes.length === 0 && (
          <Text style={styles.empty}>{tx.noThemes}</Text>
        )}

        {!busy &&
          insights?.themes.map((th, i) => {
            const color = PALETTE[i % PALETTE.length];
            return (
              <View key={`${th.name}-${i}`} style={[styles.themeCard, { borderLeftColor: color }]}>
                <View style={styles.themeHead}>
                  <Text style={styles.themeName}>{th.name}</Text>
                  <View style={[styles.countPill, { backgroundColor: color + '22' }]}>
                    <Text style={[styles.countText, { color }]}>{tx.notes(th.notes.length)}</Text>
                  </View>
                </View>
                {!!th.summary && <Text style={styles.themeSummary}>{th.summary}</Text>}
                {th.notes.slice(0, 4).map((n) => (
                  <Text key={n.id} style={styles.themeNote} numberOfLines={1}>• {n.title || tx.untitled}</Text>
                ))}
              </View>
            );
          })}

        {!busy && insights?.suggestions.length > 0 && (
          <View style={styles.suggestCard}>
            <View style={styles.suggestHead}>
              <Ionicons name="sparkles" size={16} color={T.primary} />
              <Text style={styles.suggestTitle}>{tx.suggestions}</Text>
            </View>
            {insights.suggestions.map((s, i) => (
              <View key={i} style={styles.suggestRow}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.suggestText}>{s}</Text>
              </View>
            ))}
          </View>
        )}

        {!busy && (
          <TouchableOpacity
            style={[styles.primaryBtn, (loadingNotes || notes.length === 0) && { opacity: 0.5 }]}
            onPress={runInsights}
            disabled={loadingNotes || notes.length === 0}
            activeOpacity={0.85}
          >
            <Ionicons name="analytics-outline" size={18} color="#fff" />
            <Text style={styles.primaryBtnText}>{insights ? tx.regenerate : tx.generate}</Text>
          </TouchableOpacity>
        )}
      </>
    );
  }

  function renderRelated() {
    if (!target) {
      return (
        <>
          <Text style={styles.intro}>{tx.relatedIntro}</Text>
          {loadingNotes && <ActivityIndicator color={T.primary} style={{ marginTop: 24 }} />}
          {notes.slice(0, 60).map((n) => (
            <TouchableOpacity key={n.id} style={styles.noteCard} onPress={() => runRelated(n)} activeOpacity={0.85}>
              <Ionicons name="document-text-outline" size={20} color={T.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.noteTitle} numberOfLines={1}>{n.title || tx.untitled}</Text>
                <Text style={styles.noteSnippet} numberOfLines={1}>{stripHtml(n.content)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={T.textMuted} />
            </TouchableOpacity>
          ))}
        </>
      );
    }
    return (
      <>
        <View style={styles.targetCard}>
          <Text style={styles.targetLabel}>{tx.relatedTo}</Text>
          <Text style={styles.targetTitle} numberOfLines={2}>{target.title || tx.untitled}</Text>
        </View>

        {busy && (
          <View style={styles.busyBox}>
            <ActivityIndicator color={T.primary} />
            <Text style={styles.busyText}>{tx.finding}</Text>
          </View>
        )}

        {!busy && related && related.length === 0 && <Text style={styles.empty}>{tx.noRelated}</Text>}
        {!busy &&
          related?.map((r) => (
            <View key={r.note.id} style={styles.relCard}>
              <Ionicons name="git-branch-outline" size={20} color={T.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.noteTitle} numberOfLines={1}>{r.note.title || tx.untitled}</Text>
                {!!r.reason && <Text style={styles.reason}>{r.reason}</Text>}
              </View>
            </View>
          ))}

        {!busy && (
          <TouchableOpacity style={styles.linkBtn} onPress={() => { setTarget(null); setRelated(null); }} activeOpacity={0.7}>
            <Text style={styles.linkText}>{tx.back}</Text>
          </TouchableOpacity>
        )}
      </>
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

      <View style={styles.tabs}>
        {[
          { id: 'themes', label: tx.tabThemes },
          { id: 'related', label: tx.tabRelated },
        ].map((x) => (
          <TouchableOpacity
            key={x.id}
            style={[styles.tab, tab === x.id && styles.tabOn]}
            onPress={() => !busy && setTab(x.id)}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, tab === x.id && { color: '#fff' }]}>{x.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {tab === 'themes' ? renderThemes() : renderRelated()}
      </ScrollView>
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },

  tabs: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 12 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: RADIUS.pill, backgroundColor: T.bgSubtle },
  tabOn: { backgroundColor: T.primary },
  tabText: { fontSize: T.fs(13), fontWeight: '700', color: T.textSecondary },

  container: { paddingHorizontal: 20 },
  intro: { fontSize: T.fs(14), color: T.textSecondary, lineHeight: T.fs(20), marginBottom: 16 },
  empty: { fontSize: T.fs(14), color: T.textMuted, textAlign: 'center', paddingVertical: 28 },
  busyBox: { alignItems: 'center', gap: 12, paddingVertical: 48 },
  busyText: { fontSize: T.fs(14), color: T.textSecondary },

  themeCard: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    borderLeftWidth: 5,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  themeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 },
  themeName: { flex: 1, fontSize: T.fs(16), fontWeight: '800', color: T.textPrimary },
  countPill: { borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3 },
  countText: { fontSize: T.fs(11), fontWeight: '800' },
  themeSummary: { fontSize: T.fs(13), color: T.textSecondary, lineHeight: T.fs(19), marginBottom: 8 },
  themeNote: { fontSize: T.fs(12), color: T.textMuted, paddingVertical: 1 },

  suggestCard: { backgroundColor: T.primarySoft, borderRadius: RADIUS.lg, padding: 18, marginTop: 4, marginBottom: 16 },
  suggestHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  suggestTitle: { fontSize: T.fs(15), fontWeight: '800', color: T.textPrimary },
  suggestRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  bullet: { color: T.primary, fontWeight: '800' },
  suggestText: { flex: 1, fontSize: T.fs(13), lineHeight: T.fs(20), color: T.textSecondary },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: T.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 15,
    marginTop: 8,
    ...SHADOW.card,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: T.fs(15) },

  noteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  noteTitle: { fontSize: T.fs(14), fontWeight: '700', color: T.textPrimary },
  noteSnippet: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 2 },

  targetCard: { backgroundColor: T.primarySoft, borderRadius: RADIUS.lg, padding: 16, marginBottom: 14 },
  targetLabel: { fontSize: T.fs(11), fontWeight: '800', color: T.primary, letterSpacing: 0.5 },
  targetTitle: { fontSize: T.fs(16), fontWeight: '800', color: T.textPrimary, marginTop: 4 },
  relCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: T.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  reason: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 4, lineHeight: T.fs(18) },
  linkBtn: { alignItems: 'center', paddingVertical: 14 },
  linkText: { color: T.primary, fontWeight: '700', fontSize: T.fs(14) },
});