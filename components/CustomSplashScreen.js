import { View, Text, Image, StyleSheet } from 'react-native';
import { useThemedStyles } from '../lib/settings';
import { useT } from '../lib/i18n';

export default function CustomSplashScreen() {
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Image
          source={require('../assets/images/lamora-character.png')}
          style={styles.image}
          resizeMode="contain"
        />
        <Text style={styles.title}>Lamora</Text>
        <Text style={styles.subtitle}>
          {t('splash.subtitle')}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (T) => ({
  container: {
    flex: 1,
    backgroundColor: T.bg, // Menggunakan putih bersih, bukan gradasi ungu
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  image: {
    width: 140,
    height: 140,
    marginBottom: 24,
  },
  title: {
    ...T.FONT.h1,
    fontSize: T.fs(32), // Dibuat lebih besar untuk judul utama
    color: T.primary, // Warna aksen utama (biru/ungu)
    marginBottom: 12,
  },
  subtitle: {
    ...T.FONT.body,
    fontSize: T.fs(15),
    color: T.textSecondary, // Teks abu-abu gelap, bukan putih
    textAlign: 'center',
    lineHeight: T.fs(22),
  },
});