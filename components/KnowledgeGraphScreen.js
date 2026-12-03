import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { G, Circle, Line, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

/* ------------------------------------------------------------------ */
/* KONFIGURASI                                                         */
/* ------------------------------------------------------------------ */
const W = 900;
const H = 900;
const PAD = 50;
const MAX_NOTES = 200; // jumlah catatan terbaru yang dianalisis
const MIN_NOTES_PER_TAG = 2; // tag baru dianggap penghubung kalau dipakai >= 2 catatan

const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Bangun simpul dan garis: simpul tag menghubungkan catatan yang memakai tag yang sama. */
function buildGraph(notes, categories) {
  const catColor = Object.fromEntries(categories.map((c) => [c.id, c.color]));
  const catName = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  const tagMap = new Map(); // tag huruf kecil -> { label, noteIds }
  notes.forEach((n) => {
    const seen = new Set();
    (n.tag || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((label) => {
        const key = label.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        if (!tagMap.has(key)) tagMap.set(key, { label, noteIds: [] });
        tagMap.get(key).noteIds.push(n.id);
      });
  });

  const linkedTags = [...tagMap.entries()].filter(([, v]) => v.noteIds.length >= MIN_NOTES_PER_TAG);
  const connectedNoteIds = new Set();
  linkedTags.forEach(([, v]) => v.noteIds.forEach((id) => connectedNoteIds.add(id)));

  const nodes = [];
  const index = {};
  notes
    .filter((n) => connectedNoteIds.has(n.id))
    .forEach((n) => {
      index[`n:${n.id}`] = nodes.length;
      nodes.push({
        key: `n:${n.id}`,
        type: 'note',
        label: n.title || '…',
        color: catColor[n.category_id] || null,
        category: catName[n.category_id] || null,
        tags: (n.tag || '').split(',').map((t) => t.trim()).filter(Boolean),
      });
    });

  const edges = [];
  linkedTags.forEach(([key, v]) => {
    index[`t:${key}`] = nodes.length;
    nodes.push({ key: `t:${key}`, type: 'tag', label: v.label, count: v.noteIds.length, noteIds: v.noteIds });
    v.noteIds.forEach((id) => {
      if (index[`n:${id}`] !== undefined) edges.push([index[`n:${id}`], index[`t:${key}`]]);
    });
  });

  return { nodes, edges, unlinked: notes.length - connectedNoteIds.size };
}

/** Tata letak force-directed sederhana (deterministik, tanpa library). */
function simulate(nodes, edges) {
  const n = nodes.length;
  const pos = nodes.map((_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: W / 2 + Math.cos(a) * W * 0.3, y: H / 2 + Math.sin(a) * H * 0.3, vx: 0, vy: 0 };
  });
  const ITER = 260;
  for (let it = 0; it < ITER; it++) {
    const cool = 1 - it / ITER;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pos[i].x - pos[j].x;
        let dy = pos[i].y - pos[j].y;
        const d2 = dx * dx + dy * dy + 0.01;
        const f = 3200 / d2;
        const d = Math.sqrt(d2);
        dx = (dx / d) * f;
        dy = (dy / d) * f;
        pos[i].vx += dx; pos[i].vy += dy;
        pos[j].vx -= dx; pos[j].vy -= dy;
      }
    }
    edges.forEach(([a, b]) => {
      const dx = pos[b].x - pos[a].x;
      const dy = pos[b].y - pos[a].y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.01;
      const f = (d - 95) * 0.03;
      pos[a].vx += (dx / d) * f; pos[a].vy += (dy / d) * f;
      pos[b].vx -= (dx / d) * f; pos[b].vy -= (dy / d) * f;
    });
    pos.forEach((p) => {
      p.vx += (W / 2 - p.x) * 0.004;
      p.vy += (H / 2 - p.y) * 0.004;
      p.x += Math.max(-25, Math.min(25, p.vx)) * cool;
      p.y += Math.max(-25, Math.min(25, p.vy)) * cool;
      p.vx *= 0.85; p.vy *= 0.85;
      p.x = Math.max(PAD, Math.min(W - PAD, p.x));
      p.y = Math.max(PAD, Math.min(H - PAD, p.y));
    });
  }
  return pos.map((p) => ({ x: p.x, y: p.y }));
}

/* ------------------------------------------------------------------ */
/* LAYAR                                                               */
/* ------------------------------------------------------------------ */
export default function KnowledgeGraphScreen({ onBack, onNavigate }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const en = locale === 'en-US';

  const tx = en
    ? {
        title: 'Knowledge Graph',
        empty: 'No connections yet.',
        emptyHint: 'Give the same tag to two or more notes and they will appear here, linked together.',
        unlinked: (n) => `${n} note${n === 1 ? '' : 's'} not connected yet`,
        notes: 'notes',
        noCategory: 'No category',
        tapHint: 'Tap a node to see its connections',
        tagNode: 'Tag',
        usedBy: (n) => `Used in ${n} notes`,
        closeCard: 'Close',
      }
    : {
        title: 'Knowledge Graph',
        empty: 'Belum ada koneksi.',
        emptyHint: 'Beri tag yang sama pada dua catatan atau lebih, maka catatan itu akan muncul di sini dan saling terhubung.',
        unlinked: (n) => `${n} catatan belum terhubung`,
        notes: 'catatan',
        noCategory: 'Tanpa kategori',
        tapHint: 'Ketuk simpul untuk melihat hubungannya',
        tagNode: 'Tag',
        usedBy: (n) => `Dipakai di ${n} catatan`,
        closeCard: 'Tutup',
      };

  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [scale, setScale] = useState(0.8);
  const [selected, setSelected] = useState(null); // index simpul

  const goBack = onBack || (() => onNavigate?.('Home'));

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const [n, c] = await Promise.all([
        supabase
          .from('notes')
          .select('id, title, tag, category_id')
          .eq('user_id', user.id)
          .order('updated_at', { ascending: false })
          .limit(MAX_NOTES),
        supabase.from('categories').select('id, name, color').eq('user_id', user.id),
      ]);
      setNotes(n.data || []);
      setCategories(c.data || []);
      setLoading(false);
    })();
  }, []);

  const graph = useMemo(() => {
    const g = buildGraph(notes, categories);
    const pos = g.nodes.length ? simulate(g.nodes, g.edges) : [];
    return { ...g, pos };
  }, [notes, categories]);

  const { nodes, edges, pos, unlinked } = graph;

  // simpul yang terhubung langsung dengan simpul terpilih
  const neighbors = useMemo(() => {
    if (selected === null) return null;
    const set = new Set([selected]);
    edges.forEach(([a, b]) => {
      if (a === selected) set.add(b);
      if (b === selected) set.add(a);
    });
    return set;
  }, [selected, edges]);

  const sel = selected !== null ? nodes[selected] : null;
  const connectedTitles = useMemo(() => {
    if (selected === null || !neighbors) return [];
    return [...neighbors].filter((i) => i !== selected).map((i) => nodes[i]);
  }, [selected, neighbors, nodes]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{tx.title}</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={T.primary} />
        </View>
      ) : nodes.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="git-network-outline" size={48} color={T.border} />
          <Text style={styles.emptyTitle}>{tx.empty}</Text>
          <Text style={styles.emptyHint}>{tx.emptyHint}</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <Text style={styles.subline}>
            {nodes.filter((n) => n.type === 'note').length} {tx.notes} · {nodes.filter((n) => n.type === 'tag').length} tag
            {unlinked > 0 ? ` · ${tx.unlinked(unlinked)}` : ''}
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
              <Svg width={W * scale} height={H * scale} viewBox={`0 0 ${W} ${H}`}>
                {edges.map(([a, b], i) => {
                  const active = !neighbors || (neighbors.has(a) && neighbors.has(b) && (a === selected || b === selected));
                  return (
                    <Line
                      key={i}
                      x1={pos[a].x}
                      y1={pos[a].y}
                      x2={pos[b].x}
                      y2={pos[b].y}
                      stroke={T.textMuted}
                      strokeWidth={active && neighbors ? 2 : 1}
                      opacity={active ? 0.7 : 0.12}
                    />
                  );
                })}
                {nodes.map((n, i) => {
                  const isTag = n.type === 'tag';
                  const r = isTag ? 16 + Math.min(n.count, 8) * 1.5 : 11;
                  const dim = neighbors && !neighbors.has(i);
                  const color = isTag ? T.primary : n.color || T.primary;
                  return (
                    <G key={n.key}>
                      <Circle
                        cx={pos[i].x}
                        cy={pos[i].y}
                        r={r}
                        fill={isTag ? T.primarySoft : color}
                        stroke={isTag ? T.primary : T.surface}
                        strokeWidth={selected === i ? 4 : 2}
                        opacity={dim ? 0.2 : 1}
                      />
                      <Circle
                        cx={pos[i].x}
                        cy={pos[i].y}
                        r={Math.max(r, 22)}
                        fill="transparent"
                        onPress={() => setSelected(selected === i ? null : i)}
                      />
                      <SvgText
                        x={pos[i].x}
                        y={pos[i].y + r + 13}
                        fontSize={11}
                        fontWeight={isTag ? 'bold' : 'normal'}
                        fill={isTag ? T.primary : T.textSecondary}
                        textAnchor="middle"
                        opacity={dim ? 0.2 : 1}
                      >
                        {isTag ? `#${shorten(n.label, 14)}` : shorten(n.label, 16)}
                      </SvgText>
                    </G>
                  );
                })}
              </Svg>
            </ScrollView>
          </ScrollView>

          {!sel && <Text style={[styles.tapHint, { bottom: Math.max(insets.bottom, 16) + 8 }]}>{tx.tapHint}</Text>}

          <View style={[styles.zoomBox, { bottom: Math.max(insets.bottom, 16) + (sel ? 190 : 8) }]}>
            <TouchableOpacity style={styles.zoomBtn} onPress={() => setScale((s) => Math.min(1.6, +(s + 0.2).toFixed(1)))} activeOpacity={0.8}>
              <Ionicons name="add" size={22} color={T.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.zoomBtn} onPress={() => setScale((s) => Math.max(0.4, +(s - 0.2).toFixed(1)))} activeOpacity={0.8}>
              <Ionicons name="remove" size={22} color={T.textPrimary} />
            </TouchableOpacity>
          </View>

          {sel && (
            <View style={[styles.infoCard, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <View style={styles.infoHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoTitle} numberOfLines={2}>
                    {sel.type === 'tag' ? `#${sel.label}` : sel.label}
                  </Text>
                  <Text style={styles.infoSub}>
                    {sel.type === 'tag'
                      ? `${tx.tagNode} · ${tx.usedBy(sel.count)}`
                      : sel.category || tx.noCategory}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setSelected(null)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close" size={22} color={T.textPrimary} />
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 100 }}>
                {connectedTitles.map((c) => (
                  <Text key={c.key} style={styles.infoItem} numberOfLines={1}>
                    {c.type === 'tag' ? `#${c.label}` : `• ${c.label}`}
                  </Text>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      )}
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

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
  emptyTitle: { fontSize: T.fs(16), fontWeight: '700', color: T.textPrimary },
  emptyHint: { fontSize: T.fs(14), color: T.textSecondary, textAlign: 'center', lineHeight: T.fs(20) },

  subline: { fontSize: T.fs(12), color: T.textSecondary, paddingHorizontal: 20, marginBottom: 8 },
  tapHint: { position: 'absolute', left: 20, fontSize: T.fs(12), color: T.textMuted },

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

  infoCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: T.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 20,
    paddingTop: 16,
    ...SHADOW.card,
  },
  infoHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 8 },
  infoTitle: { fontSize: T.fs(16), fontWeight: '800', color: T.textPrimary },
  infoSub: { fontSize: T.fs(12), color: T.textSecondary, marginTop: 3 },
  infoItem: { fontSize: T.fs(13), color: T.textSecondary, paddingVertical: 3 },
});