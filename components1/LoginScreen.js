import { useState } from 'react';
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';

export default function LoginScreen({ onNavigateToRegister }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleLogin() {
    setErrorMsg('');
    if (!email || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
    }
  }

  return (
    <View style={styles.container}>
      <Image
        source={require('../assets/images/lamora-character.png')}
        style={styles.image}
        resizeMode="contain"
      />
      <Text style={styles.title}>Lamora</Text>
      <Text style={styles.subtitle}>Selalu Ingat, Tak Pernah Lupa</Text>

      <View style={styles.inputWrapper}>
        <Ionicons name="mail-outline" size={20} color={COLORS.textMuted} style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={COLORS.textMuted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
      </View>

      <View style={styles.inputWrapper}>
        <Ionicons name="lock-closed-outline" size={20} color={COLORS.textMuted} style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder="Kata Sandi"
          placeholderTextColor={COLORS.textMuted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
        />
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
          <Ionicons
            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
            size={20}
            color={COLORS.textMuted}
          />
        </TouchableOpacity>
      </View>

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      <TouchableOpacity>
        <Text style={styles.forgotPassword}>Lupa kata sandi?</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.loginButton} onPress={handleLogin} disabled={loading}>
        <Text style={styles.loginButtonText}>
          {loading ? 'Memproses...' : 'Masuk'}
        </Text>
      </TouchableOpacity>

      <View style={styles.dividerRow}>
        <View style={styles.divider} />
        <Text style={styles.dividerText}>atau</Text>
        <View style={styles.divider} />
      </View>

      <TouchableOpacity style={styles.googleButton}>
        <Text style={styles.googleButtonText}>Lanjutkan dengan Google</Text>
      </TouchableOpacity>

      <View style={styles.registerRow}>
        <Text style={styles.registerText}>Belum punya akun? </Text>
        <TouchableOpacity onPress={onNavigateToRegister}>
          <Text style={styles.registerLink}>Daftar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg, // Background putih bersih
    paddingHorizontal: 24,
    paddingTop: 60,
    alignItems: 'center',
  },
  image: {
    width: 110,
    height: 110,
    marginBottom: 16,
  },
  title: {
    ...FONT.h1, // Font standar baru
    color: COLORS.primary, // Warna aksen utama
  },
  subtitle: {
    ...FONT.body,
    color: COLORS.textSecondary,
    marginBottom: 32,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgSubtle, // Background input abu-abu muda
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border, // Border tipis
    paddingHorizontal: 16,
    paddingVertical: 14,
    width: '100%',
    marginBottom: 14,
  },
  icon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  error: {
    color: COLORS.danger,
    fontSize: 13,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  forgotPassword: {
    color: COLORS.textMuted,
    fontSize: 13,
    alignSelf: 'flex-end',
    marginBottom: 20,
  },
  loginButton: {
    backgroundColor: COLORS.primary, // Tombol utama warna solid
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
    ...SHADOW.card, // Shadow halus
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 20,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    marginHorizontal: 10,
    color: COLORS.textMuted,
    fontSize: 13,
  },
  googleButton: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginBottom: 40,
  },
  googleButtonText: {
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  registerRow: {
    flexDirection: 'row',
  },
  registerText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  registerLink: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '600',
  },
});