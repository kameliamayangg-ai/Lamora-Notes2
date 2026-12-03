import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { searchNotesAI, stripHtml } from '../lib/aiNotes';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

export default function AISearchScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'AI Search',
        intro: 'Ask a question and AI will answer from your notes.',
        placeholder: 'e.g. What did we decide in the last meeting?',
        examples: ['What are my open ideas?', 'Summarize my notes about work', 'What did I plan this week?'],
        searching: 'Searching your notes...',
        answer: 'Answer',
        sources: 'Sources',
        checked: (n) => `AI looked at ${n} of your notes`,
        noNotes: 'You have no notes to search yet.',
        untitled: 'Untitled',
        failed: 'Failed',
        quotaTitle: 'Daily AI limit reached',
        quotaMsg: 'The free plan has a daily limit for AI requests. Upgrade to Premium to lift it.',
        upgrade: 'Upgrade',
        cancel: 'Cancel',
        errMsg: 'The search failed. Please try again.',
        note: 'Search covers your 300 most recent notes.',
      }
    : {
        title: 'AI Search',
        intro: 'Ajukan pertanyaan, AI akan menjawab dari catatanmu.',
        placeholder: 'mis. Apa keputusan rapat terakhir?',
        examples: ['Apa saja ide yang belum kukerjakan?', 'Rangkum catatanku tentang pekerjaan', 'Apa rencanaku minggu ini?'],
        searching: 'Mencari di catatanmu...',
        answer: 'Jawaban',
        sources: 'Sumber',
        checked: (n) => `AI memeriksa ${n} catatanmu`,
        noNotes: 'Kamu belum punya catatan untuk dicari.',
        untitled: 'Tanpa judul',
        failed: 'Gagal',
        quotaTitle: 'Batas AI harian tercapai',
        quotaMsg: 'Paket gratis punya batas harian untuk permintaan AI. Upgrade ke Premium untuk membukanya.',
        upgrade: 'Upgrade',
        cancel: 'Batal',
        errMsg: 'Pencarian gagal. Coba lagi.',
        note: 'Pencarian mencakup 300 catatan terbaru.',
      };

  const [notes, setNotes] = useState([]);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { q, answer, sources, checked }

  const goBack = onBack || (() => onNavigate?.('Home'));

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setReady(true);
        return;
      }
      const { data } = await supabase
        .from('notes')
        .select('id, title, content, tag, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(300);
      setNotes(data || []);
      setReady(true);
    })();
  }, []);

  async function run(text) {
    const q = (text ?? query).trim();
    if (!q || busy) return;
    if (notes.length === 0) {
      Alert.alert(tx.failed, tx.noNotes);
      return;
    }
    setQuery(q);
    setBusy(true);
    setResult(null);
    try {
      const r = await searchNotesAI(q, notes);
      setResult({ q, ...r });
    } catch (e) {
      if (e?.quota || e?.premium) {
        Alert.alert(tx.quotaTitle, tx.quotaMsg, [
          { text: tx.cancel, style: 'cancel' },
          { text: tx.upgrade, onPress: () => onNavigate && onNavigate('SettingsSubscription') },
        ]);
      } else {
        Alert.alert(tx.failed, tx.errMsg);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: T.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={goBack} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{tx.title}</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.container, { paddingBottom: 24 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.intro}>{tx.intro}</Text>

          {!result && !busy && (
            <View style={styles.examples}>
              {tx.examples.map((ex) => (
                <TouchableOpacity key={ex} style={styles.exChip} onPress={() => run(ex)} activeOpacity={0.8} disabled={!ready}>
                  <Ionicons name="sparkles-outline" size={14} color={T.primary} />
                  <Text style={styles.exText}>{ex}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {busy && (
            <View style={styles.busyBox}>
              <ActivityIndicator color={T.primary} />
              <Text style={styles.busyText}>{tx.searching}</Text>
            </View>
          )}

          {result && (
            <View>
              <Text style={styles.queryText}>“{result.q}”</Text>
              <View style={styles.answerCard}>
                <View style={styles.answerHead}>
                  <Ionicons name="sparkles" size={16} color={T.primary} />
                  <Text style={styles.answerLabel}>{tx.answer}</Text>
                </View>
                <Text style={styles.answerText}>{result.answer}</Text>
              </View>

              {result.sources.length > 0 && (
                <>
                  <Text style={styles.sectionLabel}>{tx.sources}</Text>
                  {result.sources.map((n) => (
                    <View key={n.id} style={styles.sourceCard}>
                      <Ionicons name="document-text-outline" size={20} color={T.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sourceTitle} numberOfLines={1}>{n.title || tx.untitled}</Text>
                        <Text style={styles.sourceSnippet} numberOfLines={2}>{stripHtml(n.content)}</Text>
                      </View>
                    </View>
                  ))}
                </>
              )}
              <Text style={styles.checked}>{tx.checked(result.checked)}</Text>
            </View>
          )}

          <Text style={styles.note}>{tx.note}</Text>
        </ScrollView>

        <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TextInput
            style={styles.input}
            placeholder={tx.placeholder}
            placeholderTextColor={T.textMuted}
            value={query}
            onChangeText={(v) => setQuery(v.slice(0, 300))}
            onSubmitEditing={() => run()}
            returnKeyType="search"
            editable={!busy}
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!query.trim() || busy || !ready) && { opacity: 0.4 }]}
            onPress={() => run()}
            disabled={!query.trim() || busy || !ready}
            activeOpacity={0.8}
          >
            <Ionicons name="search" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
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

  container: { paddingHorizontal: 20 },
  intro: { fontSize: T.fs(14), color: T.textSecondary, lineHeight: T.fs(20), marginBottom: 16 },
  examples: { gap: 10 },
  exChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.primarySoft,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  exText: { flex: 1, fontSize: T.fs(13), fontWeight: '600', color: T.primary },

  busyBox: { alignItems: 'center', gap: 12, paddingVertical: 48 },
  busyText: { fontSize: T.fs(14), color: T.textSecondary },

  queryText: { fontSize: T.fs(14), fontWeight: '700', color: T.textSecondary, marginBottom: 12 },
  answerCard: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  answerLabel: { fontSize: T.fs(13), fontWeight: '800', color: T.primary },
  answerText: { fontSize: T.fs(15), lineHeight: T.fs(23), color: T.textPrimary },

  sectionLabel: { fontSize: T.fs(12), fontWeight: '800', color: T.textSecondary, letterSpacing: 0.5, marginTop: 20, marginBottom: 10 },
  sourceCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: T.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  sourceTitle: { fontSize: T.fs(14), fontWeight: '700', color: T.textPrimary },
  sourceSnippet: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 3, lineHeight: T.fs(17) },
  checked: { fontSize: T.fs(12), color: T.textMuted, marginTop: 8 },
  note: { fontSize: T.fs(11), color: T.textMuted, textAlign: 'center', marginTop: 24 },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.primary, alignItems: 'center', justifyContent: 'center' },
});