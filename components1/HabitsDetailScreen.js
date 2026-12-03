import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline, Circle, Line, Text as SvgText } from 'react-native-svg';
import { fetchHabitDetail, WEEKDAY_LABELS } from '../lib/habits';
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';

const CHART_WIDTH = 300;
const CHART_HEIGHT = 130;
const CHART_MAX = 7; // maksimal 7 hari/minggu

export default function HabitDetailScreen({ habitId, onNavigate }) {
  const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!habitId) return;
    setLoading(true);
    const result = await fetchHabitDetail(habitId);
    setDetail(result);
    setLoading(false);
  }, [habitId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !detail) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => onNavigate && onNavigate('Habits')} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Memuat...</Text>
          <View style={{ width: 40 }} />
        </View>
      </View>
    );
  }

  const { habit, grid, weeklyHistory, consistency, bestWeekdayName } = detail;

  // Titik-titik grafik garis
  const points = weeklyHistory
    .map((value, i) => {
      const x = (i / (weeklyHistory.length - 1)) * (CHART_WIDTH - 20) + 10;
      const y = CHART_HEIGHT - (value / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Habits')} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{habit.title}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Kartu Konsistensi */}
        <View style={styles.card}>
          <View style={styles.consistencyTopRow}>
            <Text style={styles.cardLabel}>Konsistensi</Text>
            <Text style={styles.consistencyValue}>{consistency}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${consistency}%` }]} />
          </View>
        </View>

        {/* Kartu Riwayat 4 Minggu */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Riwayat 4 Minggu</Text>
          <View style={{ alignItems: 'center', marginTop: 16 }}>
            <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
              {[3, 5, 7].map((mark) => {
                const y = CHART_HEIGHT - (mark / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
                return (
                  <Line
                    key={mark}
                    x1={28}
                    y1={y}
                    x2={CHART_WIDTH}
                    y2={y}
                    stroke={COLORS.bgSubtle}
                    strokeWidth={1}
                  />
                );
              })}
              {[3, 5, 7].map((mark) => {
                const y = CHART_HEIGHT - (mark / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
                return (
                  <SvgText key={`label-${mark}`} x={0} y={y + 4} fontSize={11} fill={COLORS.textMuted} fontWeight="bold">
                    {mark}
                  </SvgText>
                );
              })}
              <Polyline points={points} fill="none" stroke={COLORS.primary} strokeWidth={3} />
              {weeklyHistory.map((value, i) => {
                const x = (i / (weeklyHistory.length - 1)) * (CHART_WIDTH - 20) + 10;
                const y = CHART_HEIGHT - (value / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
                return <Circle key={i} cx={x} cy={y} r={5} fill={COLORS.surface} stroke={COLORS.primary} strokeWidth={3} />;
              })}
            </Svg>
          </View>
          <View style={styles.weekLabelsRow}>
            {weeklyHistory.map((_, i) => (
              <Text key={i} style={styles.weekLabel}>Mgg {i + 1}</Text>
            ))}
          </View>
        </View>

        {/* Grid Kalender */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Jejak Hari Ini</Text>
          <View style={styles.gridHeaderRow}>
            {WEEKDAY_LABELS.map((label, idx) => (
              <Text key={idx} style={styles.gridHeaderLabel}>{label}</Text>
            ))}
          </View>
          {grid.map((row, rowIdx) => (
            <View key={rowIdx} style={styles.gridRow}>
              {row.map((cell, cellIdx) => (
                <View
                  key={cellIdx}
                  style={[
                    styles.gridCell,
                    cell.completed && styles.gridCellDone,
                    cell.isFuture && styles.gridCellFuture,
                  ]}
                >
                  {cell.completed && <Ionicons name="checkmark" size={14} color="#fff" />}
                </View>
              ))}
            </View>
          ))}
        </View>

        {/* Insight */}
        <View style={styles.insightCard}>
          <View style={styles.insightIconWrapper}>
            <Ionicons name="sparkles" size={20} color={COLORS.warning} />
          </View>
          <Text style={styles.insightText}>
            Kamu paling konsisten di hari <Text style={{fontWeight: '700', color: COLORS.textPrimary}}>{bestWeekdayName}</Text>, coba jadikan rutinitas tetap!
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bgSubtle },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginHorizontal: 12 },

  container: { paddingHorizontal: 20, paddingBottom: 40 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },
  cardLabel: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },

  consistencyTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  consistencyValue: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: COLORS.bgSubtle, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5, backgroundColor: COLORS.primary },

  weekLabelsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingHorizontal: 12 },
  weekLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },

  gridHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, marginBottom: 12 },
  gridHeaderLabel: { width: 32, textAlign: 'center', fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  gridCell: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellDone: { backgroundColor: COLORS.primary, ...SHADOW.card },
  gridCellFuture: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderSoft, borderStyle: 'dashed' },

  insightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: COLORS.warning + '30',
  },
  insightIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightText: { flex: 1, fontSize: 14, color: COLORS.textSecondary, lineHeight: 20 },
});