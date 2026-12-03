import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing'; // npx expo install expo-sharing
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

/* ------------------------------------------------------------------ */
/* HELPER                                                              */
/* ------------------------------------------------------------------ */

function htmlToMarkdown(html) {
  return (html || '')
    .replace(/<audio[\s\S]*?<\/audio>/gi, '[voice note]\n\n')
    .replace(/<h1[^>]*>/gi, '# ')
    .replace(/<h2[^>]*>/gi, '## ')
    .replace(/<(strong|b)[^>]*>/gi, '**')
    .replace(/<\/(strong|b)>/gi, '**')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|ul|ol)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const fmtDate = (iso) => (iso ? String(iso).slice(0, 10) : '');

function toMarkdown({ notes, tasks, habits, categories, en }) {
  const L = en
    ? { title: 'Lamora export', notes: 'Notes', tasks: 'Tasks', habits: 'Habits', untitled: 'Untitled', tags: 'Tags', cat: 'Category', due: 'due', empty: '(empty)' }
    : { title: 'Ekspor Lamora', notes: 'Catatan', tasks: 'Tugas', habits: 'Kebiasaan', untitled: 'Tanpa judul', tags: 'Tag', cat: 'Kategori', due: 'tenggat', empty: '(kosong)' };
  const catName = Object.fromEntries((categories || []).map((c) => [c.id, c.name]));
  const out = [`# ${L.title}`, '', `${new Date().toISOString().slice(0, 10)}`, ''];

  if (notes) {
    out.push(`## ${L.notes} (${notes.length})`, '');
    notes.forEach((n) => {
      out.push(`### ${n.title || L.untitled}`, '');
      const meta = [];
      if (catName[n.category_id]) meta.push(`${L.cat}: ${catName[n.category_id]}`);
      if (n.tag) meta.push(`${L.tags}: ${n.tag}`);
      meta.push(fmtDate(n.updated_at || n.created_at));
      out.push(`_${meta.join(' · ')}_`, '');
      if (Array.isArray(n.checklist) && n.checklist.length) {
        n.checklist.forEach((c) => out.push(`- [${c.done ? 'x' : ' '}] ${c.title}`));
        out.push('');
      }
      out.push(htmlToMarkdown(n.content) || L.empty, '');
    });
  }

  if (tasks) {
    out.push(`## ${L.tasks} (${tasks.length})`, '');
    tasks.forEach((t) => {
      const extra = [];
      if (t.due_date) extra.push(`${L.due} ${t.due_date}${t.due_time ? ' ' + String(t.due_time).slice(0, 5) : ''}`);
      if (t.priority) extra.push(t.priority);
      out.push(`- [${t.is_done ? 'x' : ' '}] ${t.title}${extra.length ? ` (${extra.join(', ')})` : ''}`);
      if (t.description) out.push(`  ${String(t.description).replace(/\n/g, '\n  ')}`);
      if (Array.isArray(t.subtasks)) {
        t.subtasks.forEach((s) => {
          const label = typeof s === 'string' ? s : s.title || s.text || '';
          const done = typeof s === 'object' && (s.done ?? s.is_done);
          if (label) out.push(`  - [${done ? 'x' : ' '}] ${label}`);
        });
      }
    });
    out.push('');
  }

  if (habits) {
    out.push(`## ${L.habits} (${habits.length})`, '');
    habits.forEach((h) => out.push(`- ${h.title}`));
    out.push('');
  }

  return out.join('\n');
}

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */

export default function ExportDataScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'Export data',
        intro: 'Download a copy of your data. You can save it to Files, Drive, or send it to another app.',
        include: 'What to include',
        notes: 'Notes',
        tasks: 'Tasks',
        habits: 'Habits',
        format: 'Format',
        jsonSub: 'Complete, for backup or other apps',
        mdSub: 'Readable text, for reading or printing',
        export: 'Export now',
        pickOne: 'Choose at least one type of data to export.',
        failed: 'Export failed',
        noShare: 'Sharing is not available on this device.',
        done: (n, t, h) => `Exported ${n} notes, ${t} tasks, ${h} habits.`,
        note: 'Files attached to notes and voice notes are not included, only their text and links.',
      }
    : {
        title: 'Export data',
        intro: 'Unduh salinan datamu. Bisa disimpan ke Files, Drive, atau dikirim ke aplikasi lain.',
        include: 'Yang disertakan',
        notes: 'Catatan',
        tasks: 'Tugas',
        habits: 'Kebiasaan',
        format: 'Format',
        jsonSub: 'Lengkap, untuk cadangan atau aplikasi lain',
        mdSub: 'Teks yang mudah dibaca atau dicetak',
        export: 'Ekspor sekarang',
        pickOne: 'Pilih minimal satu jenis data untuk diekspor.',
        failed: 'Ekspor gagal',
        noShare: 'Fitur berbagi tidak tersedia di perangkat ini.',
        done: (n, t, h) => `Berhasil mengekspor ${n} catatan, ${t} tugas, ${h} kebiasaan.`,
        note: 'File lampiran dan catatan suara tidak ikut diekspor, hanya teks dan tautannya.',
      };

  const [include, setInclude] = useState({ notes: true, tasks: true, habits: true });
  const [format, setFormat] = useState('json');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  const goBack = onBack || (() => onNavigate?.('Settings'));

  async function handleExport() {
    if (!include.notes && !include.tasks && !include.habits) {
      Alert.alert(tx.failed, tx.pickOne);
      return;
    }
    setBusy(true);
    setResult('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No session');
      const uid = user.id;

      const [n, c, t, h] = await Promise.all([
        include.notes
          ? supabase
              .from('notes')
              .select('id, title, content, tag, color, category_id, is_pinned, checklist, created_at, updated_at')
              .eq('user_id', uid)
              .order('created_at', { ascending: true })
          : null,
        include.notes ? supabase.from('categories').select('id, name, color').eq('user_id', uid) : null,
        include.tasks
          ? supabase
              .from('tasks')
              .select('id, title, description, due_date, due_time, priority, is_done, completed_at, subtasks, created_at')
              .eq('user_id', uid)
              .order('created_at', { ascending: true })
          : null,
        include.habits
          ? supabase.from('habits').select('*').eq('user_id', uid).order('created_at', { ascending: true })
          : null,
      ]);
      for (const r of [n, c, t, h]) if (r?.error) throw r.error;

      const notes = n ? n.data || [] : null;
      const categories = c ? c.data || [] : null;
      const tasks = t ? t.data || [] : null;
      const habits = h ? h.data || [] : null;

      const stamp = new Date().toISOString().slice(0, 10);
      const isJson = format === 'json';
      const text = isJson
        ? JSON.stringify(
            {
              app: 'Lamora',
              exported_at: new Date().toISOString(),
              ...(notes ? { categories, notes } : {}),
              ...(tasks ? { tasks } : {}),
              ...(habits ? { habits } : {}),
            },
            null,
            2
          )
        : toMarkdown({ notes, tasks, habits, categories, en });

      const file = new File(Paths.cache, `lamora-export-${stamp}.${isJson ? 'json' : 'md'}`);
      if (file.exists) file.delete();
      file.create();
      file.write(text);

      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(tx.failed, tx.noShare);
        return;
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: isJson ? 'application/json' : 'text/markdown',
        dialogTitle: tx.title,
      });
      setResult(tx.done(notes?.length || 0, tasks?.length || 0, habits?.length || 0));
    } catch (e) {
      Alert.alert(tx.failed, e?.message || '');
    } finally {
      setBusy(false);
    }
  }

  function Row({ keyName, label }) {
    return (
      <View style={styles.row}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Switch
          value={include[keyName]}
          onValueChange={(v) => setInclude((p) => ({ ...p, [keyName]: v }))}
          trackColor={{ true: T.primary, false: T.border }}
        />
      </View>
    );
  }

  function FormatOption({ id, label, sub, icon }) {
    const on = format === id;
    return (
      <TouchableOpacity
        style={[styles.formatCard, on && styles.formatCardOn]}
        onPress={() => setFormat(id)}
        activeOpacity={0.8}
      >
        <Ionicons name={icon} size={22} color={on ? T.primary : T.textMuted} />
        <View style={{ flex: 1 }}>
          <Text style={styles.formatTitle}>{label}</Text>
          <Text style={styles.formatSub}>{sub}</Text>
        </View>
        <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? T.primary : T.textMuted} />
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

      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>{tx.intro}</Text>

        <Text style={styles.label}>{tx.include}</Text>
        <View style={styles.card}>
          {Row({ keyName: 'notes', label: tx.notes })}
          <View style={styles.divider} />
          {Row({ keyName: 'tasks', label: tx.tasks })}
          <View style={styles.divider} />
          {Row({ keyName: 'habits', label: tx.habits })}
        </View>

        <Text style={styles.label}>{tx.format}</Text>
        <FormatOption id="json" label="JSON" sub={tx.jsonSub} icon="code-slash-outline" />
        <FormatOption id="md" label="Markdown" sub={tx.mdSub} icon="document-text-outline" />

        <TouchableOpacity
          style={[styles.exportBtn, busy && { opacity: 0.7 }]}
          onPress={handleExport}
          disabled={busy}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="download-outline" size={20} color="#fff" />
              <Text style={styles.exportText}>{tx.export}</Text>
            </>
          )}
        </TouchableOpacity>

        {!!result && <Text style={styles.result}>{result}</Text>}
        <Text style={styles.note}>{tx.note}</Text>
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

  container: { paddingHorizontal: 20 },
  intro: { fontSize: T.fs(14), color: T.textSecondary, lineHeight: T.fs(20), marginBottom: 8 },
  label: { fontSize: T.fs(12), fontWeight: '800', color: T.textSecondary, letterSpacing: 0.5, marginTop: 20, marginBottom: 12 },

  card: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  rowLabel: { fontSize: T.fs(15), fontWeight: '600', color: T.textPrimary },
  divider: { height: 1, backgroundColor: T.borderSoft },

  formatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1.5,
    borderColor: T.borderSoft,
  },
  formatCardOn: { borderColor: T.primary },
  formatTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  formatSub: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 2 },

  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: T.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    marginTop: 24,
    ...SHADOW.card,
  },
  exportText: { color: '#fff', fontWeight: '700', fontSize: T.fs(16) },
  result: { fontSize: T.fs(13), color: T.success, textAlign: 'center', marginTop: 14 },
  note: { fontSize: T.fs(12), color: T.textMuted, textAlign: 'center', marginTop: 14, lineHeight: T.fs(17) },
});