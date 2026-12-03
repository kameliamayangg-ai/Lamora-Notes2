import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { generateMindMap } from '../lib/ai';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

/* ------------------------------------------------------------------ */
/* KONFIGURASI TATA LETAK                                              */
/* ------------------------------------------------------------------ */
const NODE_W = 150;
const NODE_H = 46;
const GAP_X = 56;
const GAP_Y = 14;
const PAD = 24;
const MAX_DEPTH = 3; // tingkat di bawah topik utama
const PALETTE = ['#6C5CE7', '#00B894', '#E17055', '#0984E3', '#C14F8E', '#E1A800'];

const stripHtml = (html) =>
  (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

// Pecah teks jadi maksimal `maxLines` baris pendek untuk dimuat di dalam node
function wrapText(text, maxChars = 20, maxLines = 2) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (let w of words) {
    while (w.length > maxChars) {
      if (cur) {
        lines.push(cur);
        cur = '';
      }
      lines.push(w.slice(0, maxChars));
      w = w.slice(maxChars);
    }
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1].replace(/.{0,1}$/, '…');
    return cut;
  }
  return lines.length ? lines : [''];
}

// Tata letak pohon horizontal: akar di kiri, cabang ke kanan
function layoutTree(tree) {
  const nodes = [];
  const links = [];
  let leafIndex = 0;
  let maxDepth = 0;

  function walk(node, depth, color, parent) {
    maxDepth = Math.max(maxDepth, depth);
    const entry = {
      title: String(node?.title || '').slice(0, 60),
      depth,
      color,
      x: PAD + depth * (NODE_W + GAP_X),
      y: 0,
    };
    nodes.push(entry);

    const kids = depth < MAX_DEPTH && Array.isArray(node?.children) ? node.children.slice(0, 6) : [];
    let y;
    if (kids.length === 0) {
      y = PAD + leafIndex * (NODE_H + GAP_Y);
      leafIndex += 1;
    } else {
      const ys = kids.map((k, i) =>
        walk(k, depth + 1, depth === 0 ? PALETTE[i % PALETTE.length] : color, entry)
      );
      y = (ys[0] + ys[ys.length - 1]) / 2;
    }
    entry.y = y;
    if (parent) links.push({ from: parent, to: entry });
    return y;
  }

  walk(tree, 0, null, null);
  return {
    nodes,
    links,
    width: PAD * 2 + (maxDepth + 1) * NODE_W + maxDepth * GAP_X,
    height: PAD * 2 + leafIndex * NODE_H + Math.max(leafIndex - 1, 0) * GAP_Y,
  };
}

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */
export default function MindMapScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'Mind Map',
        pick: 'Pick a note and AI will turn it into a mind map.',
        empty: 'You have no notes yet. Create a note first.',
        untitled: 'Untitled',
        generating: 'AI is building your mind map...',
        failed: 'Failed',
        errMsg: 'Could not build the mind map. Please try again.',
        retry: 'Try again',
        tooShort: 'This note is too short to make a mind map. Add some more text first.',
        regenerate: 'Regenerate',
        another: 'Pick another note',
        saved: 'SAVED MAPS',
        fromNote: 'CREATE FROM A NOTE',
        delSaved: 'Delete saved map',
        delSavedQ: 'Delete this saved mind map? Your note is not affected.',
        confirmDel: 'Delete',
        cancel: 'Cancel',
      }
    : {
        title: 'Mind Map',
        pick: 'Pilih catatan, lalu AI akan menyusunnya menjadi mind map.',
        empty: 'Kamu belum punya catatan. Buat catatan dulu.',
        untitled: 'Tanpa judul',
        generating: 'AI sedang menyusun mind map...',
        failed: 'Gagal',
        errMsg: 'Mind map gagal dibuat. Coba lagi.',
        retry: 'Coba lagi',
        tooShort: 'Catatan ini terlalu pendek untuk dibuat mind map. Tambahkan teks dulu.',
        regenerate: 'Buat ulang',
        another: 'Pilih catatan lain',
        saved: 'TERSIMPAN',
        fromNote: 'BUAT DARI CATATAN',
        delSaved: 'Hapus mind map tersimpan',
        delSavedQ: 'Hapus mind map tersimpan ini? Catatanmu tidak ikut terhapus.',
        confirmDel: 'Hapus',
        cancel: 'Batal',
      };

  const [notes, setNotes] = useState([]);
  const [saved, setSaved] = useState([]); // mind map tersimpan
  const [uid, setUid] = useState(null);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [selected, setSelected] = useState(null); // catatan yang dipilih
  const [status, setStatus] = useState('pick'); // 'pick' | 'loading' | 'map' | 'error'
  const [tree, setTree] = useState(null);
  const [scale, setScale] = useState(1);
  const requestId = useRef(0);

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
        .select('id, title, content, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(50);
      setUid(user.id);
      setNotes(data || []);
      // tabel mind_maps boleh belum ada: dianggap kosong
      const sm = await supabase
        .from('mind_maps')
        .select('id, note_id, title, tree, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false });
      if (!sm.error) setSaved(sm.data || []);
      setLoadingNotes(false);
    })();
  }, []);

  // Simpan hasil ke database: satu peta per catatan (dibuat ulang = menimpa)
  const persist = useCallback(
    async (note, result) => {
      if (!uid) return;
      const cols = 'id, note_id, title, tree, updated_at';
      const payload = { title: note.title || result.title || '', tree: result, updated_at: new Date().toISOString() };
      const existing = saved.find((x) => x.note_id === note.id);
      const { data, error } = existing
        ? await supabase.from('mind_maps').update(payload).eq('id', existing.id).select(cols).single()
        : await supabase.from('mind_maps').insert({ ...payload, user_id: uid, note_id: note.id }).select(cols).single();
      if (error) {
        console.warn('Gagal menyimpan mind map:', error.message);
        return;
      }
      setSaved((prev) => [data, ...prev.filter((x) => x.id !== data.id)]);
    },
    [uid, saved]
  );

  function openSaved(m) {
    requestId.current += 1;
    const note = notes.find((n) => n.id === m.note_id);
    setSelected(note || { id: m.note_id, title: m.title }); // tanpa `content` = tidak bisa dibuat ulang
    setTree(m.tree);
    setScale(1);
    setStatus('map');
  }

  function deleteSaved(m) {
    Alert.alert(tx.delSaved, tx.delSavedQ, [
      { text: tx.cancel, style: 'cancel' },
      {
        text: tx.confirmDel,
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('mind_maps').delete().eq('id', m.id);
          if (error) {
            Alert.alert(tx.failed, error.message);
            return;
          }
          setSaved((prev) => prev.filter((x) => x.id !== m.id));
        },
      },
    ]);
  }

  const generate = useCallback(
    async (note) => {
      const body = stripHtml(note.content);
      if (body.length < 20) {
        Alert.alert(tx.failed, tx.tooShort);
        return;
      }
      const id = ++requestId.current;
      setSelected(note);
      setStatus('loading');
      setScale(1);
      try {
        const source = [note.title, body].filter(Boolean).join('\n\n').slice(0, 3500);
        const result = await generateMindMap(source);
        if (id !== requestId.current) return; // dibatalkan pengguna
        setTree(result);
        setStatus('map');
        persist(note, result);
      } catch (e) {
        if (id !== requestId.current) return;
        setStatus('error');
      }
    },
    [tx.failed, tx.tooShort, persist]
  );

  function backToPick() {
    requestId.current += 1; // abaikan hasil yang masih berjalan
    setStatus('pick');
    setTree(null);
  }

  const map = useMemo(() => (tree ? layoutTree(tree) : null), [tree]);

  function renderMap() {
    const { nodes, links, width, height } = map;
    return (
      <View style={{ flex: 1 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
            <Svg width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`}>
              {links.map((l, i) => {
                const x1 = l.from.x + NODE_W;
                const y1 = l.from.y + NODE_H / 2;
                const x2 = l.to.x;
                const y2 = l.to.y + NODE_H / 2;
                const mx = (x1 + x2) / 2;
                return (
                  <Path
                    key={i}
                    d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                    stroke={l.to.color || T.primary}
                    strokeWidth={2}
                    fill="none"
                    opacity={0.7}
                  />
                );
              })}
              {nodes.map((n, i) => {
                const isRoot = n.depth === 0;
                const color = n.color || T.primary;
                const lines = wrapText(n.title, isRoot ? 18 : 20, 2);
                const lineH = 15;
                const startY = n.y + NODE_H / 2 - ((lines.length - 1) * lineH) / 2 + 4;
                return (
                  <G key={i}>
                    <Rect
                      x={n.x}
                      y={n.y}
                      width={NODE_W}
                      height={NODE_H}
                      rx={12}
                      fill={isRoot ? T.primary : color + '22'}
                      stroke={isRoot ? T.primary : color}
                      strokeWidth={1.5}
                    />
                    {lines.map((line, li) => (
                      <SvgText
                        key={li}
                        x={n.x + NODE_W / 2}
                        y={startY + li * lineH}
                        fontSize={12}
                        fontWeight={isRoot || n.depth === 1 ? 'bold' : 'normal'}
                        fill={isRoot ? '#fff' : T.textPrimary}
                        textAnchor="middle"
                      >
                        {line}
                      </SvgText>
                    ))}
                  </G>
                );
              })}
            </Svg>
          </ScrollView>
        </ScrollView>

        <View style={[styles.zoomBox, { bottom: Math.max(insets.bottom, 16) + 8 }]}>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => setScale((s) => Math.min(1.8, +(s + 0.2).toFixed(1)))} activeOpacity={0.8}>
            <Ionicons name="add" size={22} color={T.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.zoomBtn} onPress={() => setScale((s) => Math.max(0.4, +(s - 0.2).toFixed(1)))} activeOpacity={0.8}>
            <Ionicons name="remove" size={22} color={T.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={status === 'pick' ? goBack : backToPick} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {status === 'pick' ? tx.title : selected?.title || tx.untitled}
        </Text>
        {status === 'map' && selected && selected.content !== undefined ? (
          <TouchableOpacity onPress={() => generate(selected)} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="refresh" size={20} color={T.textPrimary} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {status === 'pick' && (
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          {saved.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>{tx.saved}</Text>
              {saved.map((m) => (
                <TouchableOpacity key={m.id} style={styles.card} onPress={() => openSaved(m)} activeOpacity={0.85}>
                  <View style={styles.cardIcon}>
                    <Ionicons name="bookmark" size={20} color={T.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{m.title || tx.untitled}</Text>
                    <Text style={styles.cardSnippet}>
                      {new Date(m.updated_at).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => deleteSaved(m)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="trash-outline" size={20} color={T.textMuted} />
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
              <Text style={[styles.sectionLabel, { marginTop: 16 }]}>{tx.fromNote}</Text>
            </>
          )}
          <Text style={styles.hint}>{tx.pick}</Text>
          {loadingNotes && <ActivityIndicator color={T.primary} style={{ marginTop: 24 }} />}
          {!loadingNotes && notes.length === 0 && <Text style={styles.empty}>{tx.empty}</Text>}
          {notes.map((n) => {
            const snippet = stripHtml(n.content);
            return (
              <TouchableOpacity key={n.id} style={styles.card} onPress={() => generate(n)} activeOpacity={0.85}>
                <View style={styles.cardIcon}>
                  <Ionicons name="scan-outline" size={20} color={T.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{n.title || tx.untitled}</Text>
                  {!!snippet && <Text style={styles.cardSnippet} numberOfLines={2}>{snippet}</Text>}
                </View>
                <Ionicons name="chevron-forward" size={18} color={T.textMuted} />
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {status === 'loading' && (
        <View style={styles.center}>
          <ActivityIndicator color={T.primary} size="large" />
          <Text style={styles.centerText}>{tx.generating}</Text>
        </View>
      )}

      {status === 'error' && (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={44} color={T.danger} />
          <Text style={styles.centerText}>{tx.errMsg}</Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => generate(selected)} activeOpacity={0.85}>
            <Text style={styles.primaryBtnText}>{tx.retry}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkBtn} onPress={backToPick} activeOpacity={0.7}>
            <Text style={styles.linkText}>{tx.another}</Text>
          </TouchableOpacity>
        </View>
      )}

      {status === 'map' && map && renderMap()}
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
  headerTitle: { flex: 1, textAlign: 'center', fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary, marginHorizontal: 12 },

  container: { paddingHorizontal: 20, paddingBottom: 40 },
  hint: { fontSize: T.fs(14), color: T.textSecondary, marginBottom: 16, lineHeight: T.fs(20) },
  empty: { fontSize: T.fs(14), color: T.textMuted, textAlign: 'center', marginTop: 40 },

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
  sectionLabel: { fontSize: T.fs(12), fontWeight: '800', color: T.textSecondary, letterSpacing: 0.5, marginBottom: 12 },
  cardIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: T.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  cardSnippet: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 4, lineHeight: T.fs(17) },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 14 },
  centerText: { fontSize: T.fs(14), color: T.textSecondary, textAlign: 'center' },
  primaryBtn: { backgroundColor: T.primary, borderRadius: RADIUS.md, paddingHorizontal: 28, paddingVertical: 14, marginTop: 6 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: T.fs(15) },
  linkBtn: { paddingVertical: 8 },
  linkText: { color: T.primary, fontWeight: '600', fontSize: T.fs(14) },

  zoomBox: { position: 'absolute', right: 20, gap: 10 },
  zoomBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
});