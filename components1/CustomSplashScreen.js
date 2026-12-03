import { View, Text, Image, StyleSheet } from 'react-native';
import { COLORS, FONT } from '../lib/theme';

export default function CustomSplashScreen() {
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
          Tempat di Mana,{'\n'}Catatan Tidak Pernah Terlupakan
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg, // Menggunakan putih bersih, bukan gradasi ungu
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
    ...FONT.h1,
    fontSize: 32, // Dibuat lebih besar untuk judul utama
    color: COLORS.primary, // Warna aksen utama (biru/ungu)
    marginBottom: 12,
  },
  subtitle: {
    ...FONT.body,
    fontSize: 15,
    color: COLORS.textSecondary, // Teks abu-abu gelap, bukan putih
    textAlign: 'center',
    lineHeight: 22,
  },
});