import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polyline, Circle, Line, Text as SvgText } from 'react-native-svg';
import { fetchHabitDetail, WEEKDAY_LABELS } from '../lib/habits';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT } from '../lib/i18n';

const CHART_WIDTH = 300;
const CHART_HEIGHT = 130;
const CHART_MAX = 7; // maksimal 7 hari/minggu

export default function HabitDetailScreen({ habitId, onNavigate }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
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
            <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('detail.loading')}</Text>
          <View style={{ width: 40 }} />
        </View>
      </View>
    );
  }

  const { habit, grid, weeklyHistory, consistency, bestWeekdayIndex } = detail;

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
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{habit.title}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Kartu Konsistensi */}
        <View style={styles.card}>
          <View style={styles.consistencyTopRow}>
            <Text style={styles.cardLabel}>{t('detail.consistency')}</Text>
            <Text style={styles.consistencyValue}>{consistency}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${consistency}%` }]} />
          </View>
        </View>

        {/* Kartu Riwayat 4 Minggu */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>{t('detail.history')}</Text>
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
                    stroke={T.bgSubtle}
                    strokeWidth={1}
                  />
                );
              })}
              {[3, 5, 7].map((mark) => {
                const y = CHART_HEIGHT - (mark / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
                return (
                  <SvgText key={`label-${mark}`} x={0} y={y + 4} fontSize={11} fill={T.textMuted} fontWeight="bold">
                    {mark}
                  </SvgText>
                );
              })}
              <Polyline points={points} fill="none" stroke={T.primary} strokeWidth={3} />
              {weeklyHistory.map((value, i) => {
                const x = (i / (weeklyHistory.length - 1)) * (CHART_WIDTH - 20) + 10;
                const y = CHART_HEIGHT - (value / CHART_MAX) * (CHART_HEIGHT - 20) - 10;
                return <Circle key={i} cx={x} cy={y} r={5} fill={T.surface} stroke={T.primary} strokeWidth={3} />;
              })}
            </Svg>
          </View>
          <View style={styles.weekLabelsRow}>
            {weeklyHistory.map((_, i) => (
              <Text key={i} style={styles.weekLabel}>{t('detail.week', { n: i + 1 })}</Text>
            ))}
          </View>
        </View>

        {/* Grid Kalender */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>{t('detail.today')}</Text>
          <View style={styles.gridHeaderRow}>
            {WEEKDAY_LABELS.map((label, idx) => (
              <Text key={idx} style={styles.gridHeaderLabel}>{t('weekdayShort.' + idx)}</Text>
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
            <Ionicons name="sparkles" size={20} color={T.warning} />
          </View>
          <Text style={styles.insightText}>
            {t('detail.insightPre')}<Text style={{fontWeight: '700', color: T.textPrimary}}>{t('weekday.' + bestWeekdayIndex)}</Text>{t('detail.insightPost')}
          </Text>
        </View>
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
  headerTitle: { flex: 1, textAlign: 'center', fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary, marginHorizontal: 12 },

  container: { paddingHorizontal: 20, paddingBottom: 40 },
  card: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  cardLabel: { fontSize: T.fs(15), fontWeight: '800', color: T.textPrimary },

  consistencyTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  consistencyValue: { fontSize: T.fs(24), fontWeight: '800', color: T.primary },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: T.bgSubtle, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5, backgroundColor: T.primary },

  weekLabelsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingHorizontal: 12 },
  weekLabel: { fontSize: T.fs(11), color: T.textMuted, fontWeight: '700' },

  gridHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, marginBottom: 12 },
  gridHeaderLabel: { width: 32, textAlign: 'center', fontSize: T.fs(12), fontWeight: '700', color: T.textMuted },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  gridCell: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: T.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellDone: { backgroundColor: T.primary, ...SHADOW.card },
  gridCellFuture: { backgroundColor: T.surface, borderWidth: 1, borderColor: T.borderSoft, borderStyle: 'dashed' },

  insightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.warningSoft,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: T.warning + '30',
  },
  insightIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightText: { flex: 1, fontSize: T.fs(14), color: T.textSecondary, lineHeight: T.fs(20) },
});