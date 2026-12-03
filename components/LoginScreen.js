import { useState } from 'react';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT } from '../lib/i18n';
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

export default function LoginScreen({ onNavigateToRegister, onNavigateToForgot }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleLogin() {
    setErrorMsg('');
    if (!email || !password) {
      setErrorMsg(t('login.required'));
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
      <Text style={styles.subtitle}>{t('login.tagline')}</Text>

      <View style={styles.inputWrapper}>
        <Ionicons name="mail-outline" size={20} color={T.textMuted} style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder={t('common.email')}
          placeholderTextColor={T.textMuted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
      </View>

      <View style={styles.inputWrapper}>
        <Ionicons name="lock-closed-outline" size={20} color={T.textMuted} style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder={t('common.password')}
          placeholderTextColor={T.textMuted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
        />
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
          <Ionicons
            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
            size={20}
            color={T.textMuted}
          />
        </TouchableOpacity>
      </View>

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

      <TouchableOpacity onPress={onNavigateToForgot} style={{ alignSelf: 'flex-end' }}>
        <Text style={styles.forgotPassword}>{t('login.forgot')}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.loginButton} onPress={handleLogin} disabled={loading}>
        <Text style={styles.loginButtonText}>
          {loading ? t('common.processing') : t('login.submit')}
        </Text>
      </TouchableOpacity>

      <View style={styles.dividerRow}>
        <View style={styles.divider} />
        <Text style={styles.dividerText}>{t('common.or')}</Text>
        <View style={styles.divider} />
      </View>

      <TouchableOpacity style={styles.googleButton}>
        <Text style={styles.googleButtonText}>{t('login.google')}</Text>
      </TouchableOpacity>

      <View style={styles.registerRow}>
        <Text style={styles.registerText}>{t('login.noAccount')}</Text>
        <TouchableOpacity onPress={onNavigateToRegister}>
          <Text style={styles.registerLink}>{t('login.register')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (T) => ({
  container: {
    flex: 1,
    backgroundColor: T.bg, // Background putih bersih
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
    ...T.FONT.h1, // Font standar baru
    color: T.primary, // Warna aksen utama
  },
  subtitle: {
    ...T.FONT.body,
    color: T.textSecondary,
    marginBottom: 32,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.bgSubtle, // Background input abu-abu muda
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.border, // Border tipis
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
    fontSize: T.fs(15),
    color: T.textPrimary,
  },
  error: {
    color: T.danger,
    fontSize: T.fs(13),
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  forgotPassword: {
    color: T.textMuted,
    fontSize: T.fs(13),
    alignSelf: 'flex-end',
    marginBottom: 20,
  },
  loginButton: {
    backgroundColor: T.primary, // Tombol utama warna solid
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
    ...SHADOW.card, // Shadow halus
  },
  loginButtonText: {
    color: '#fff',
    fontSize: T.fs(16),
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
    backgroundColor: T.border,
  },
  dividerText: {
    marginHorizontal: 10,
    color: T.textMuted,
    fontSize: T.fs(13),
  },
  googleButton: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.border,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginBottom: 40,
  },
  googleButtonText: {
    fontSize: T.fs(15),
    fontWeight: '500',
    color: T.textPrimary,
  },
  registerRow: {
    flexDirection: 'row',
  },
  registerText: {
    fontSize: T.fs(14),
    color: T.textSecondary,
  },
  registerLink: {
    fontSize: T.fs(14),
    color: T.primary,
    fontWeight: '600',
  },
});