import { useState } from 'react';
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
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import LegalDocModal from './ui/LegalDocModal';

export default function RegisterScreen({ onNavigateToLogin }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [legalSlug, setLegalSlug] = useState(null); // 'terms' | 'privacy' | null

  const en = useLocale() === 'en-US';
  const tx = en
    ? {
        agree: 'I agree to the ',
        terms: 'Terms & Conditions',
        and: ' and ',
        privacy: 'Privacy Policy',
        mustAgree: 'Please agree to the Terms & Conditions and Privacy Policy',
      }
    : {
        agree: 'Saya menyetujui ',
        terms: 'Syarat & Ketentuan',
        and: ' dan ',
        privacy: 'Kebijakan Privasi',
        mustAgree: 'Setujui Syarat & Ketentuan dan Kebijakan Privasi terlebih dahulu',
      };

  async function handleRegister() {
    setErrorMsg('');
    setSuccessMsg('');

    if (!email || !password || !confirmPassword) {
      setErrorMsg(t('reg.required'));
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(t('reg.mismatch'));
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t('reg.minLen'));
      return;
    }

    if (!agreed) {
      setErrorMsg(tx.mustAgree);
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      // Waktu persetujuan disimpan di user_metadata akun (auth.users.raw_user_meta_data)
      options: { data: { terms_accepted_at: new Date().toISOString() } },
    });
    setLoading(false);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setSuccessMsg(t('reg.success'));
    }
  }

  return (
    <View style={styles.container}>
      <Image
        source={require('../assets/images/lamora-character.png')}
        style={styles.image}
        resizeMode="contain"
      />
      <Text style={styles.title}>{t('reg.title')}</Text>
      <Text style={styles.subtitle}>{t('reg.subtitle')}</Text>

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

      <View style={styles.inputWrapper}>
        <Ionicons name="lock-closed-outline" size={20} color={T.textMuted} style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder={t('reg.confirm')}
          placeholderTextColor={T.textMuted}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry={!showPassword}
        />
      </View>

      <View style={styles.termsRow}>
        <TouchableOpacity
          onPress={() => setAgreed(!agreed)}
          activeOpacity={0.7}
          style={[styles.checkbox, agreed && styles.checkboxOn]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {agreed && <Ionicons name="checkmark" size={16} color="#fff" />}
        </TouchableOpacity>
        <Text style={styles.termsText}>
          {tx.agree}
          <Text style={styles.termsLink} onPress={() => setLegalSlug('terms')}>
            {tx.terms}
          </Text>
          {tx.and}
          <Text style={styles.termsLink} onPress={() => setLegalSlug('privacy')}>
            {tx.privacy}
          </Text>
        </Text>
      </View>

      {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}
      {successMsg ? <Text style={styles.success}>{successMsg}</Text> : null}

      <TouchableOpacity
        style={[styles.registerButton, !agreed && { opacity: 0.5 }]}
        onPress={handleRegister}
        disabled={loading || !agreed}
      >
        <Text style={styles.registerButtonText}>
          {loading ? t('common.processing') : t('login.register')}
        </Text>
      </TouchableOpacity>

      <View style={styles.loginRow}>
        <Text style={styles.loginText}>{t('reg.haveAccount')}</Text>
        <TouchableOpacity onPress={onNavigateToLogin}>
          <Text style={styles.loginLink}>{t('login.submit')}</Text>
        </TouchableOpacity>
      </View>

      <LegalDocModal
        slug={legalSlug}
        visible={!!legalSlug}
        onClose={() => setLegalSlug(null)}
      />
    </View>
  );
}

const makeStyles = (T) => ({
  container: {
    flex: 1,
    backgroundColor: T.bg, // Background putih
    paddingHorizontal: 24,
    paddingTop: 60,
    alignItems: 'center',
  },
  image: {
    width: 90,
    height: 90,
    marginBottom: 16,
  },
  title: {
    ...T.FONT.h1,
    color: T.primary,
  },
  subtitle: {
    ...T.FONT.body,
    color: T.textSecondary,
    marginBottom: 28,
    textAlign: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.bgSubtle, // Abu-abu muda
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.border,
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
  success: {
    color: T.success, // Warna hijau untuk pesan sukses
    fontSize: T.fs(13),
    marginBottom: 8,
    textAlign: 'center',
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    width: '100%',
    marginTop: 2,
    marginBottom: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: T.border,
    backgroundColor: T.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: T.primary, borderColor: T.primary },
  termsText: { flex: 1, fontSize: T.fs(13), color: T.textSecondary, lineHeight: T.fs(19) },
  termsLink: { color: T.primary, fontWeight: '600' },
  registerButton: {
    backgroundColor: T.primary, // Tombol solid primary
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 24,
    ...SHADOW.card,
  },
  registerButtonText: {
    color: '#fff',
    fontSize: T.fs(16),
    fontWeight: '600',
  },
  loginRow: {
    flexDirection: 'row',
  },
  loginText: {
    fontSize: T.fs(14),
    color: T.textSecondary,
  },
  loginLink: {
    fontSize: T.fs(14),
    color: T.primary,
    fontWeight: '600',
  },
});