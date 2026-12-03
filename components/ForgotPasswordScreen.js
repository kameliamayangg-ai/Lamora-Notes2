import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useLocale } from '../lib/i18n';

const RESEND_SECONDS = 60; // Supabase membatasi kirim ulang email sekitar 1x per 60 detik

/**
 * Alur Lupa Password (tanpa deep link, memakai kode OTP dari email):
 *
 *  mode="request"      -> langkah 1: masukkan email, langkah 2: masukkan kode 6 digit.
 *                         Saat kode benar, Supabase membuat sesi dan memicu event
 *                         PASSWORD_RECOVERY (ditangkap di App.js).
 *  mode="newPassword"  -> dipanggil App.js setelah event itu: isi kata sandi baru.
 *
 * SYARAT di Supabase: Authentication > Emails > template "Reset Password"
 * harus memuat {{ .Token }} (kode), bukan hanya {{ .ConfirmationURL }}.
 */
export default function ForgotPasswordScreen({ mode = 'request', onBack, onDone }) {
  const T = useTheme();
  const locale = useLocale();
  const en = locale === 'en-US';
  const styles = useThemedStyles(makeStyles);

  const tx = en
    ? {
        title: 'Forgot password',
        titleNew: 'Create new password',
        subEmail: "Enter your account email and we'll send you a verification code.",
        subCode: 'Enter the code we sent to',
        subNew: 'Choose a new password for your account.',
        email: 'Email',
        code: 'Verification code',
        newPass: 'New password',
        confirmPass: 'Confirm new password',
        sendCode: 'Send code',
        verify: 'Verify code',
        save: 'Save new password',
        resend: 'Resend code',
        resendIn: (n) => `Resend code in ${n}s`,
        back: 'Back to sign in',
        changeEmail: 'Use a different email',
        sent: 'If the email is registered, a code has been sent.',
        reqEmail: 'Please enter your email',
        reqCode: 'Please enter the code from your email',
        reqPass: 'Please fill in both password fields',
        mismatch: 'Passwords do not match',
        minLen: 'Password must be at least 6 characters',
        processing: 'Processing...',
      }
    : {
        title: 'Lupa kata sandi',
        titleNew: 'Buat kata sandi baru',
        subEmail: 'Masukkan email akunmu, kami kirimkan kode verifikasi.',
        subCode: 'Masukkan kode yang dikirim ke',
        subNew: 'Pilih kata sandi baru untuk akunmu.',
        email: 'Email',
        code: 'Kode verifikasi',
        newPass: 'Kata sandi baru',
        confirmPass: 'Konfirmasi kata sandi baru',
        sendCode: 'Kirim kode',
        verify: 'Verifikasi kode',
        save: 'Simpan kata sandi baru',
        resend: 'Kirim ulang kode',
        resendIn: (n) => `Kirim ulang kode dalam ${n} dtk`,
        back: 'Kembali ke halaman masuk',
        changeEmail: 'Pakai email lain',
        sent: 'Jika email terdaftar, kode sudah dikirim.',
        reqEmail: 'Email wajib diisi',
        reqCode: 'Masukkan kode dari emailmu',
        reqPass: 'Kedua kolom kata sandi wajib diisi',
        mismatch: 'Kata sandi tidak sama',
        minLen: 'Kata sandi minimal 6 karakter',
        processing: 'Memproses...',
      };

  const isNew = mode === 'newPassword';
  const [step, setStep] = useState('email'); // 'email' | 'code'
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function sendCode() {
    setErrorMsg('');
    setInfoMsg('');
    const clean = email.trim();
    if (!clean) {
      setErrorMsg(tx.reqEmail);
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(clean);
    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setEmail(clean);
    setStep('code');
    setCooldown(RESEND_SECONDS);
    setInfoMsg(tx.sent);
  }

  async function verifyCode() {
    setErrorMsg('');
    setInfoMsg('');
    const token = code.replace(/\s/g, '');
    if (!token) {
      setErrorMsg(tx.reqCode);
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' });
    setLoading(false);
    // Kalau berhasil, App.js menerima event PASSWORD_RECOVERY dan memindahkan
    // pengguna ke langkah "kata sandi baru". Di sini hanya perlu menangani error.
    if (error) setErrorMsg(error.message);
  }

  async function savePassword() {
    setErrorMsg('');
    if (!password || !confirm) {
      setErrorMsg(tx.reqPass);
      return;
    }
    if (password !== confirm) {
      setErrorMsg(tx.mismatch);
      return;
    }
    if (password.length < 6) {
      setErrorMsg(tx.minLen);
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    onDone && onDone();
  }

  function renderPasswordInput(value, onChange, placeholder) {
    return (
      <View style={styles.inputWrapper}>
        <Ionicons name="lock-closed-outline" size={20} color={T.textMuted} style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={T.textMuted}
          value={value}
          onChangeText={onChange}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
        />
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
          <Ionicons
            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
            size={20}
            color={T.textMuted}
          />
        </TouchableOpacity>
      </View>
    );
  }

  const primary = (label, onPress) => (
    <TouchableOpacity style={styles.button} onPress={onPress} disabled={loading} activeOpacity={0.85}>
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={styles.buttonText}>{label}</Text>
      )}
    </TouchableOpacity>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: T.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Image
          source={require('../assets/images/lamora-character.png')}
          style={styles.image}
          resizeMode="contain"
        />
        <Text style={styles.title}>{isNew ? tx.titleNew : tx.title}</Text>
        <Text style={styles.subtitle}>
          {isNew ? tx.subNew : step === 'email' ? tx.subEmail : `${tx.subCode}\n${email}`}
        </Text>

        {isNew ? (
          <>
            {renderPasswordInput(password, setPassword, tx.newPass)}
            {renderPasswordInput(confirm, setConfirm, tx.confirmPass)}
            {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}
            {primary(loading ? tx.processing : tx.save, savePassword)}
          </>
        ) : step === 'email' ? (
          <>
            <View style={styles.inputWrapper}>
              <Ionicons name="mail-outline" size={20} color={T.textMuted} style={styles.icon} />
              <TextInput
                style={styles.input}
                placeholder={tx.email}
                placeholderTextColor={T.textMuted}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>
            {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}
            {primary(loading ? tx.processing : tx.sendCode, sendCode)}
          </>
        ) : (
          <>
            <View style={styles.inputWrapper}>
              <Ionicons name="keypad-outline" size={20} color={T.textMuted} style={styles.icon} />
              <TextInput
                style={[styles.input, { letterSpacing: 4 }]}
                placeholder={tx.code}
                placeholderTextColor={T.textMuted}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                maxLength={10}
              />
            </View>
            {infoMsg ? <Text style={styles.info}>{infoMsg}</Text> : null}
            {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}
            {primary(loading ? tx.processing : tx.verify, verifyCode)}

            <TouchableOpacity onPress={sendCode} disabled={cooldown > 0 || loading} style={styles.linkBtn}>
              <Text style={[styles.link, (cooldown > 0 || loading) && { opacity: 0.5 }]}>
                {cooldown > 0 ? tx.resendIn(cooldown) : tx.resend}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setStep('email');
                setCode('');
                setErrorMsg('');
                setInfoMsg('');
              }}
              style={styles.linkBtn}
            >
              <Text style={styles.link}>{tx.changeEmail}</Text>
            </TouchableOpacity>
          </>
        )}

        {!isNew && (
          <TouchableOpacity onPress={onBack} style={[styles.linkBtn, { marginTop: 16 }]}>
            <Text style={styles.backText}>{tx.back}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (T) => ({
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 40,
    alignItems: 'center',
  },
  image: { width: 110, height: 110, marginBottom: 16 },
  title: { ...T.FONT.h1, color: T.primary, textAlign: 'center' },
  subtitle: {
    ...T.FONT.body,
    color: T.textSecondary,
    marginBottom: 28,
    marginTop: 6,
    textAlign: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    width: '100%',
    marginBottom: 14,
  },
  icon: { marginRight: 10 },
  input: { flex: 1, fontSize: T.fs(15), color: T.textPrimary },
  error: { color: T.danger, fontSize: T.fs(13), marginBottom: 10, alignSelf: 'flex-start' },
  info: { color: T.textSecondary, fontSize: T.fs(13), marginBottom: 10, alignSelf: 'flex-start' },
  button: {
    backgroundColor: T.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 10,
    ...SHADOW.card,
  },
  buttonText: { color: '#fff', fontSize: T.fs(16), fontWeight: '600' },
  linkBtn: { paddingVertical: 8 },
  link: { color: T.primary, fontSize: T.fs(14), fontWeight: '600' },
  backText: { color: T.textSecondary, fontSize: T.fs(14) },
});