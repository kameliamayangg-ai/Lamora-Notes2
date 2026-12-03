import { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../../lib/settings';
import { useLocale } from '../../lib/i18n';
import { usePremium } from '../../lib/premium';
import { useStyles } from '../settings/SettingsShared';

/**
 * Pembungkus fitur khusus Premium.
 *
 *   <PremiumGate fullScreen feature="Daily Review" onBack={...} onNavigate={onNavigate}>
 *     ...isi fitur...
 *   </PremiumGate>
 *
 * Premium (termasuk masa uji coba) -> isi fitur ditampilkan.
 * Gratis -> kartu gembok, tombol uji coba 7 hari (kalau masih tersedia), dan tombol Upgrade.
 * fullScreen = tampilkan sebagai satu halaman penuh dengan tombol kembali.
 */
export default function PremiumGate({
  feature,
  description,
  onNavigate,
  onBack,
  fullScreen = false,
  children,
}) {
  const { theme: T } = useSettings();
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const { isPremium, loading, trialAvailable, startTrial } = usePremium();
  const s = useStyles(makeStyles);
  const [starting, setStarting] = useState(false);

  if (loading) return null;
  if (isPremium) return children;

  const en = locale === 'en-US';

  async function handleTrial() {
    setStarting(true);
    const { error } = await startTrial();
    setStarting(false);
    if (error) {
      Alert.alert(en ? 'Could not start trial' : 'Gagal memulai uji coba', error.message);
      return;
    }
    Alert.alert(
      en ? '7-day trial started' : 'Uji coba 7 hari dimulai',
      en ? 'Enjoy all Premium features.' : 'Selamat menikmati semua fitur Premium.'
    );
  }

  const card = (
    <View style={s.card}>
      <View style={s.iconWrap}>
        <Ionicons name="lock-closed" size={28} color={T.accent} />
      </View>
      <Text style={s.title}>{feature}</Text>
      <Text style={s.desc}>
        {description ||
          (en
            ? 'This feature is available on Premium.'
            : 'Fitur ini hanya tersedia untuk pengguna Premium.')}
      </Text>

      {trialAvailable && (
        <TouchableOpacity
          style={[s.button, starting && { opacity: 0.6 }]}
          activeOpacity={0.85}
          disabled={starting}
          onPress={handleTrial}
        >
          {starting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.buttonText}>{en ? 'Try free for 7 days' : 'Coba gratis 7 hari'}</Text>
          )}
        </TouchableOpacity>
      )}

      <TouchableOpacity
        style={trialAvailable ? s.buttonOutline : s.button}
        activeOpacity={0.85}
        onPress={() => onNavigate && onNavigate('SettingsSubscription')}
      >
        <Text style={trialAvailable ? s.buttonOutlineText : s.buttonText}>
          {en ? 'Upgrade to Premium' : 'Upgrade ke Premium'}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={trialAvailable ? T.accent : '#fff'} />
      </TouchableOpacity>
    </View>
  );

  if (!fullScreen) return card;

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={onBack} activeOpacity={0.7} style={s.backBtn}>
          <Ionicons name="arrow-back" size={24} color={T.text} />
        </TouchableOpacity>
        <Text style={s.topTitle}>{feature}</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={s.center}>{card}</View>
    </View>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.text },
  center: { flex: 1, justifyContent: 'center' },

  card: {
    alignItems: 'center',
    backgroundColor: T.surface,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: T.border,
    padding: 24,
    margin: 20,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: T.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: T.fs(18), fontWeight: '800', color: T.text, textAlign: 'center' },
  desc: {
    fontSize: T.fs(13),
    color: T.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: T.fs(19),
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: T.accent,
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 24,
    marginTop: 18,
    minWidth: 220,
  },
  buttonText: { fontSize: T.fs(14), fontWeight: '700', color: '#fff' },
  buttonOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: T.accent,
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginTop: 12,
    minWidth: 220,
  },
  buttonOutlineText: { fontSize: T.fs(14), fontWeight: '700', color: T.accent },
});