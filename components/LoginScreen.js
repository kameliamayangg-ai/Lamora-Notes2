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
        <Ionicons name="mail-outline" size={20} color="#9B8AC4" style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#B3A6D9"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
      </View>

      <View style={styles.inputWrapper}>
        <Ionicons name="lock-closed-outline" size={20} color="#9B8AC4" style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder="Kata Sandi"
          placeholderTextColor="#B3A6D9"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
        />
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
          <Ionicons
            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
            size={20}
            color="#9B8AC4"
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
    backgroundColor: '#F3EBFF',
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
    fontSize: 26,
    fontWeight: 'bold',
    color: '#8B6FD1',
  },
  subtitle: {
    fontSize: 13,
    color: '#A794D1',
    marginBottom: 32,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6DAF7',
    borderRadius: 16,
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
    color: '#5B4A82',
  },
  error: {
    color: '#D9534F',
    fontSize: 13,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  forgotPassword: {
    color: '#9B8AC4',
    fontSize: 13,
    alignSelf: 'flex-end',
    marginBottom: 20,
  },
  loginButton: {
    backgroundColor: '#9B87E0',
    borderRadius: 16,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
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
    backgroundColor: '#D9CCEE',
  },
  dividerText: {
    marginHorizontal: 10,
    color: '#A794D1',
    fontSize: 13,
  },
  googleButton: {
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 16,
    width: '100%',
    alignItems: 'center',
    marginBottom: 40,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  googleButtonText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#333',
  },
  registerRow: {
    flexDirection: 'row',
  },
  registerText: {
    fontSize: 14,
    color: '#333',
  },
  registerLink: {
    fontSize: 14,
    color: '#8B6FD1',
    fontWeight: '600',
  },
});