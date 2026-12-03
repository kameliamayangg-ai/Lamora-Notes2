import { useState, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS } from '../../lib/theme';
import { useTheme, useThemedStyles } from '../../lib/settings';
import { useT } from '../../lib/i18n';

/**
 * Picker jam gaya roda (seperti "Add Alarm" di iOS), tanpa pustaka tambahan.
 *
 * Dirender sebagai overlay (bukan <Modal>) supaya aman dipakai di dalam Modal lain.
 * Taruh sebagai child TERAKHIR di dalam view layar/modal yang ingin ditutupi.
 *
 * Props:
 *  - visible    : boolean
 *  - value      : 'HH:MM' atau '' (jam yang sedang terpilih)
 *  - fallback   : 'HH:MM' dipakai kalau value kosong (default '09:00')
 *  - title      : judul di tengah header
 *  - allowClear : tampilkan tombol "Hapus jam"
 *  - onCancel, onConfirm('HH:MM'), onClear
 */

const ITEM_H = 44;
const VISIBLE = 5;
const WHEEL_H = ITEM_H * VISIBLE;
const PAD = ITEM_H * Math.floor(VISIBLE / 2);

const pad = (n) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad(i));

function parseTime(value, fallback) {
  const re = /^(\d{1,2}):(\d{2})/;
  const m = re.exec(value || '') || re.exec(fallback || '09:00') || [null, '9', '00'];
  return [Math.min(23, Number(m[1])), Math.min(59, Number(m[2]))];
}

function Wheel({ data, initialIndex, onChange }) {
  const styles = useThemedStyles(makeStyles);
  const ref = useRef(null);
  const liveRef = useRef(initialIndex);
  const [live, setLive] = useState(initialIndex);

  const indexFromY = (y) => Math.max(0, Math.min(data.length - 1, Math.round(y / ITEM_H)));

  function handleScroll(e) {
    const i = indexFromY(e.nativeEvent.contentOffset.y);
    if (i !== liveRef.current) {
      liveRef.current = i;
      setLive(i);
    }
  }

  function commit(e) {
    const i = indexFromY(e.nativeEvent.contentOffset.y);
    liveRef.current = i;
    setLive(i);
    onChange(i);
  }

  function selectIndex(i) {
    ref.current?.scrollTo({ y: i * ITEM_H, animated: true });
    liveRef.current = i;
    setLive(i);
    onChange(i);
  }

  return (
    <ScrollView
      ref={ref}
      style={styles.wheel}
      contentContainerStyle={{ paddingVertical: PAD }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_H}
      decelerationRate="fast"
      scrollEventThrottle={16}
      nestedScrollEnabled
      onLayout={() => ref.current?.scrollTo({ y: initialIndex * ITEM_H, animated: false })}
      onScroll={handleScroll}
      onMomentumScrollEnd={commit}
      onScrollEndDrag={commit}
    >
      {data.map((label, i) => {
        const d = Math.abs(i - live);
        const textStyle = d === 0 ? styles.itemActive : d === 1 ? styles.itemNear : styles.itemFar;
        return (
          <TouchableOpacity key={label} style={styles.item} activeOpacity={0.6} onPress={() => selectIndex(i)}>
            <Text style={textStyle}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

function Sheet({ value, fallback, title, allowClear, onCancel, onConfirm, onClear }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [initH, initM] = useRef(parseTime(value, fallback)).current;
  const hourRef = useRef(initH);
  const minRef = useRef(initM);

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onCancel} />

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.grabber} />

        <View style={styles.headerRow}>
          <TouchableOpacity onPress={onCancel} hitSlop={10} activeOpacity={0.7}>
            <Text style={styles.headerAction}>{t('common.cancel')}</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{title || t('picker.title')}</Text>
          <TouchableOpacity
            onPress={() => onConfirm(`${pad(hourRef.current)}:${pad(minRef.current)}`)}
            hitSlop={10}
            activeOpacity={0.7}
          >
            <Text style={[styles.headerAction, { fontWeight: '800' }]}>{t('tasks.save')}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.wheelsRow}>
          <View style={styles.band} pointerEvents="none" />
          <Wheel data={HOURS} initialIndex={initH} onChange={(i) => (hourRef.current = i)} />
          <Text style={styles.colon}>:</Text>
          <Wheel data={MINUTES} initialIndex={initM} onChange={(i) => (minRef.current = i)} />
        </View>

        {allowClear && (
          <TouchableOpacity style={styles.clearButton} onPress={onClear} activeOpacity={0.7}>
            <Ionicons name="close-circle-outline" size={16} color={T.danger} />
            <Text style={styles.clearText}>{t('picker.clear')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function TimeWheelPicker({
  visible,
  value,
  fallback = '09:00',
  title,
  allowClear = false,
  onCancel,
  onConfirm,
  onClear,
}) {
  if (!visible) return null; // di-unmount saat tertutup, jadi tiap dibuka roda mulai dari value terbaru
  return (
    <Sheet
      value={value}
      fallback={fallback}
      title={title}
      allowClear={allowClear}
      onCancel={onCancel}
      onConfirm={onConfirm}
      onClear={onClear}
    />
  );
}

/** Tombol bergaya input yang menampilkan jam terpilih. Ketuk untuk membuka picker. */
export function TimeField({ value, placeholder, onPress, style }) {
  const T = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <TouchableOpacity style={[styles.field, style]} onPress={onPress} activeOpacity={0.7}>
      <Ionicons name="time-outline" size={18} color={T.primary} />
      <Text style={[styles.fieldText, !value && styles.fieldPlaceholder]}>{value || placeholder}</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (T) => ({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 100, elevation: 100 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: 24,
    paddingTop: 10,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: T.border, marginBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  headerAction: { fontSize: T.fs(15), fontWeight: '600', color: T.primary },
  headerTitle: { fontSize: T.fs(16), fontWeight: '800', color: T.textPrimary },

  wheelsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: WHEEL_H },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: PAD,
    height: ITEM_H,
    borderRadius: RADIUS.md,
    backgroundColor: T.bgSubtle,
  },
  wheel: { width: 96, height: WHEEL_H },
  item: { height: ITEM_H, alignItems: 'center', justifyContent: 'center' },
  itemActive: { fontSize: T.fs(30), fontWeight: '800', color: T.textPrimary },
  itemNear: { fontSize: T.fs(22), fontWeight: '500', color: T.textMuted },
  itemFar: { fontSize: T.fs(18), fontWeight: '400', color: T.border },
  colon: { fontSize: T.fs(30), fontWeight: '800', color: T.textPrimary, width: 28, textAlign: 'center' },

  clearButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, marginTop: 4 },
  clearText: { fontSize: T.fs(14), fontWeight: '700', color: T.danger },

  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.bgSubtle,
    borderWidth: 1,
    borderColor: T.borderSoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  fieldText: { fontSize: T.fs(15), fontWeight: '700', color: T.textPrimary },
  fieldPlaceholder: { fontWeight: '400', color: T.textMuted },
});