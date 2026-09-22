import { View, Text, Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export default function CustomSplashScreen() {
  return (
    <LinearGradient
      colors={['#F3EBFF', '#B39DDB']}
      style={styles.container}
    >
      <Image
        source={require('../assets/images/lamora-character.png')}
        style={styles.image}
        resizeMode="contain"
      />
      <Text style={styles.title}>Lamora</Text>
      <Text style={styles.subtitle}>
        Tempat di Mana,{'\n'}Catatan Tidak Pernah Terlupakan
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  image: {
    width: 140,
    height: 140,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#fff',
    textAlign: 'center',
    opacity: 0.9,
  },
});