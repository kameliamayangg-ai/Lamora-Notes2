import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline, Circle, Line, Text as SvgText } from 'react-native-svg';
import { fetchHabitDetail, WEEKDAY_LABELS } from '../lib/habits';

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
          <TouchableOpacity onPress={() => onNavigate && onNavigate('Habits')} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={22} color="#3A2E5C" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Memuat...</Text>
          <View style={{ width: 22 }} />
        </View>
      </View>
    );
  }

  const { habit, grid, weeklyHistory, consistency, bestWeekdayName } = detail;

  // Titik-titik grafik garis (dibalik supaya urut minggu 1 -> minggu 4)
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
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Habits')} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color="#3A2E5C" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{habit.title}</Text>
        <TouchableOpacity activeOpacity={0.7}>
          <Ionicons name="ellipsis-horizontal" size={20} color="#3A2E5C" />
        </TouchableOpacity>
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
          <Svg width={CHART_WIDTH} height={CHART_HEIGHT} style={{ marginTop: 8 }}>
            {[3, 5, 7].map((mark) => {
              const y = CHART_HEIGHT - (mark / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
              return (
                <Line
                  key={mark}
                  x1={28}
                  y1={y}
                  x2={CHART_WIDTH}
                  y2={y}
                  stroke="#EDE4FA"
                  strokeWidth={1}
                />
              );
            })}
            {[3, 5, 7].map((mark) => {
              const y = CHART_HEIGHT - (mark / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
              return (
                <SvgText key={`label-${mark}`} x={0} y={y + 4} fontSize={10} fill="#A794D1">
                  {mark} hari
                </SvgText>
              );
            })}
            <Polyline points={points} fill="none" stroke="#8B6FD1" strokeWidth={2.5} />
            {weeklyHistory.map((value, i) => {
              const x = (i / (weeklyHistory.length - 1)) * (CHART_WIDTH - 20) + 10;
              const y = CHART_HEIGHT - (value / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
              return <Circle key={i} cx={x} cy={y} r={4} fill="#8B6FD1" />;
            })}
          </Svg>
          <View style={styles.weekLabelsRow}>
            {weeklyHistory.map((_, i) => (
              <Text key={i} style={styles.weekLabel}>Minggu {i + 1}</Text>
            ))}
          </View>
        </View>

        {/* Grid Kalender */}
        <View style={styles.card}>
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
                />
              ))}
            </View>
          ))}
        </View>

        {/* Insight */}
        <View style={styles.insightCard}>
          <View style={styles.insightIconWrapper}>
            <Ionicons name="sparkles" size={16} color="#8B6FD1" />
          </View>
          <Text style={styles.insightText}>
            Kamu paling konsisten di hari {bestWeekdayName}, coba jadikan rutinitas tetap!
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3EBFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: '#3A2E5C', marginHorizontal: 8 },

  container: { paddingHorizontal: 20, paddingBottom: 30 },

  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#8B6FD1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  cardLabel: { fontSize: 13, fontWeight: '700', color: '#3A2E5C' },

  consistencyTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  consistencyValue: { fontSize: 16, fontWeight: '800', color: '#8B6FD1' },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: '#EDE4FA', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: '#8B6FD1' },

  weekLabelsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, paddingHorizontal: 4 },
  weekLabel: { fontSize: 10, color: '#A794D1', fontWeight: '600' },

  gridHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  gridHeaderLabel: { width: 30, textAlign: 'center', fontSize: 11, fontWeight: '700', color: '#A794D1' },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  gridCell: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#EDE4FA',
  },
  gridCellDone: { backgroundColor: '#8B6FD1' },
  gridCellFuture: { backgroundColor: '#F7F3FC' },

  insightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EDE4FA',
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  insightIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightText: { flex: 1, fontSize: 12.5, color: '#3A2E5C', lineHeight: 18 },
});