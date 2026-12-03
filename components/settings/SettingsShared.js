import { useMemo } from 'react';
import { View, Text, Image, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../../lib/settings';
import { useT } from '../../lib/i18n';
import BottomNav from '../ui/BottomNav';

const FLOWER = require('../../assets/home/flower.png');
const STAR = require('../../assets/home/star.png');

// style yang bergantung pada tema (mode terang/gelap, warna aksen, ukuran teks)
export function useStyles(factory) {
  const { theme } = useSettings();
  return useMemo(() => StyleSheet.create(factory(theme)), [theme, factory]);
}

/* ------------------------------------------------------------------ */
/* STYLE UMUM (dipakai semua layar pengaturan)                         */
/* ------------------------------------------------------------------ */

const generalStyles = (T) => ({
  sectionTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.text, marginBottom: 12, marginTop: 4 },
  card: {
    backgroundColor: T.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 14,
    shadowColor: T.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: T.dark ? 0 : 0.08,
    shadowRadius: 14,
    elevation: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  rowIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: T.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  rowBody: { flex: 1, paddingRight: 10 },
  rowTitle: { fontSize: T.fs(15), fontWeight: '700', color: T.text },
  rowDesc: { fontSize: T.fs(12.5), color: T.textSecondary, marginTop: 3, lineHeight: T.fs(18) },
  divider: { height: 1, backgroundColor: T.border, marginLeft: 60 },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.accentSoft,
    borderRadius: 18,
    padding: 16,
    marginTop: 14,
  },
  infoText: { flex: 1, fontSize: T.fs(13), color: T.textSecondary, marginLeft: 12, lineHeight: T.fs(19) },
});

export function useG() {
  return useStyles(generalStyles);
}

/** Baris pengaturan: ikon (atau elemen kustom) + judul + deskripsi + elemen kanan. */
export function SettingRow({ icon, iconColor, iconNode, title, desc, right, onPress, last }) {
  const { theme: T } = useSettings();
  const g = useG();
  const Wrapper = onPress ? TouchableOpacity : View;
  return (
    <>
      <Wrapper style={g.row} onPress={onPress} activeOpacity={0.7}>
        <View style={g.rowIcon}>{iconNode || <Ionicons name={icon} size={22} color={iconColor || T.accent} />}</View>
        <View style={g.rowBody}>
          <Text style={g.rowTitle}>{title}</Text>
          {!!desc && <Text style={g.rowDesc}>{desc}</Text>}
        </View>
        {right}
      </Wrapper>
      {!last && <View style={g.divider} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* KERANGKA LAYAR: header + hero + lembar konten + BottomNav           */
/* ------------------------------------------------------------------ */

const shellStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  hero: { paddingHorizontal: 20, paddingBottom: 22, overflow: 'hidden' },
  blob: {
    position: 'absolute',
    right: -70,
    top: -90,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: T.accentSoft,
    opacity: T.dark ? 0.5 : 0.75,
  },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  topTitle: { fontSize: T.fs(17), fontWeight: '800', color: T.text },
  heroBody: { flexDirection: 'row', alignItems: 'center', minHeight: 110 },
  heroTitle: { fontSize: T.fs(27), fontWeight: '800', color: T.text },
  heroSub: { fontSize: T.fs(14), color: T.textSecondary, marginTop: 8, lineHeight: T.fs(21) },
  heroArt: { width: 124, height: 118, alignItems: 'center', justifyContent: 'center' },
  artCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: T.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: T.dark ? 0 : 0.22,
    shadowRadius: 16,
    elevation: 4,
  },
  artFlower: { position: 'absolute', right: 0, bottom: 4, width: 38, height: 40, resizeMode: 'contain' },
  artStar: { position: 'absolute', left: 4, top: 6, width: 22, height: 22, resizeMode: 'contain', opacity: 0.8 },
  sheet: {
    backgroundColor: T.dark ? T.bg : T.surface2,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 30,
    minHeight: 480,
  },
});

export function ScreenShell({ title, subtitle, icon, onBack, onNavigate, children }) {
  const { theme: T } = useSettings();
  const insets = useSafeAreaInsets();
  const t = useT();
  const s = useStyles(shellStyles);

  return (
    <View style={s.screen}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={[s.hero, { paddingTop: insets.top + 10 }]}>
          <View style={s.blob} pointerEvents="none" />
          <View style={s.topBar}>
            <TouchableOpacity onPress={onBack} hitSlop={14} activeOpacity={0.7}>
              <Ionicons name="arrow-back" size={24} color={T.text} />
            </TouchableOpacity>
            <Text style={s.topTitle}>{t('settings.title')}</Text>
            <View style={{ width: 24 }} />
          </View>

          <View style={s.heroBody}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={s.heroTitle}>{title}</Text>
              <Text style={s.heroSub}>{subtitle}</Text>
            </View>
            <View style={s.heroArt}>
              {!!icon && (
                <View style={s.artCircle}>
                  <Ionicons name={icon} size={50} color={T.accent} />
                </View>
              )}
              <Image source={FLOWER} style={s.artFlower} pointerEvents="none" />
              <Image source={STAR} style={s.artStar} pointerEvents="none" />
            </View>
          </View>
        </View>

        <View style={s.sheet}>{children}</View>
      </ScrollView>

      <BottomNav activeTab="Settings" onNavigate={onNavigate} />
    </View>
  );
}