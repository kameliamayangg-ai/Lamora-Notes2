import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { supabase } from '../lib/supabase';
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';

export default function EditProfileScreen({ profile, email, onClose, onSaved }) {
  const insets = useSafeAreaInsets();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || null);

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const displayInitial = (fullName || email || '?').charAt(0).toUpperCase();

  async function handleChangeAvatar() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Izin dibutuhkan', 'Aplikasi butuh akses galeri untuk memilih foto.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.5,
      allowsEditing: true,
      aspect: [1, 1],
    });

    if (result.canceled) return;

    try {
      setUploadingAvatar(true);
      const { data: { user } } = await supabase.auth.getUser();
      const path = `${user.id}/avatar-${Date.now()}.jpg`;

      const file = new File(result.assets[0].uri);
      const arrayBuffer = await file.arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from('note-media')
        .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: false });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage.from('note-media').getPublicUrl(path);
      setAvatarUrl(publicUrlData.publicUrl);
    } catch (e) {
      Alert.alert('Gagal', 'Tidak bisa mengunggah foto. ' + (e?.message || ''));
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSave() {
    if (!fullName.trim()) {
      Alert.alert('Gagal', 'Nama lengkap tidak boleh kosong.');
      return;
    }
    if (!username.trim()) {
      Alert.alert('Gagal', 'Nama pengguna tidak boleh kosong.');
      return;
    }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        username: username.trim().toLowerCase(),
        bio: bio.trim(),
        phone: phone.trim(),
        avatar_url: avatarUrl,
      })
      .eq('id', user.id);

    setSaving(false);

    if (error) {
      if (error.code === '23505') {
        Alert.alert('Gagal', 'Nama pengguna sudah dipakai orang lain.');
      } else {
        Alert.alert('Gagal', 'Tidak bisa menyimpan perubahan.');
      }
      return;
    }

    onSaved?.();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit Profil</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.avatarWrapper}>
              <View style={styles.avatarCircle}>
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarFallbackText}>{displayInitial}</Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.avatarCameraButton}
                onPress={handleChangeAvatar}
                activeOpacity={0.8}
                disabled={uploadingAvatar}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="camera" size={16} color="#fff" />
                )}
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={handleChangeAvatar} disabled={uploadingAvatar}>
              <Text style={styles.changePhotoText}>Ubah Foto Profil</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="person-outline" size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Informasi Pribadi</Text>
            </View>

            <Text style={styles.label}>Nama Lengkap</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.inputFlex}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Nama lengkap"
                placeholderTextColor={COLORS.textMuted}
              />
              <Ionicons name="pencil-outline" size={18} color={COLORS.textMuted} />
            </View>

            <Text style={styles.label}>Nama Pengguna (Username)</Text>
            <View style={styles.inputRow}>
              <Text style={styles.usernamePrefix}>@</Text>
              <TextInput
                style={styles.inputFlex}
                value={username}
                onChangeText={(t) => setUsername(t.replace(/[^a-z0-9._]/gi, ''))}
                placeholder="username"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.labelRow}>
              <Text style={styles.label}>Bio Singkat</Text>
              <Text style={styles.charCount}>{bio.length} / 150</Text>
            </View>
            <TextInput
              style={styles.bioInput}
              value={bio}
              onChangeText={(t) => setBio(t.slice(0, 150))}
              placeholder="Ceritakan sedikit tentang dirimu..."
              placeholderTextColor={COLORS.textMuted}
              multiline
              maxLength={150}
            />
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="mail-outline" size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>Kontak & Akun</Text>
            </View>

            <Text style={styles.label}>Alamat Email</Text>
            <View style={styles.inputRowDisabled}>
              <Ionicons name="mail-outline" size={18} color={COLORS.textMuted} />
              <Text style={styles.inputDisabledText}>{email}</Text>
            </View>

            <Text style={styles.label}>Nomor Telepon</Text>
            <View style={styles.inputRow}>
              <Ionicons name="call-outline" size={18} color={COLORS.primary} />
              <TextInput
                style={styles.inputFlex}
                value={phone}
                onChangeText={setPhone}
                placeholder="+62 8xx-xxxx-xxxx"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="phone-pad"
              />
            </View>
          </View>

          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSave}
            activeOpacity={0.85}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="save-outline" size={20} color="#fff" />
                <Text style={styles.saveButtonText}>Simpan Perubahan</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelButton} onPress={onClose} activeOpacity={0.7}>
            <Text style={styles.cancelButtonText}>Batal</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bgSubtle },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  
  scrollContent: { paddingHorizontal: 20, paddingTop: 8, gap: 16 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },
  
  avatarWrapper: { 
    alignSelf: 'center', 
    marginBottom: 16, 
    position: 'relative',
    width: 100, 
    height: 100, 
  },
  avatarCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden', 
    borderWidth: 3,
    borderColor: COLORS.surface,
    ...SHADOW.card,
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarFallbackText: { color: '#fff', fontWeight: '800', fontSize: 36 },
  
  // INI BAGIAN YANG DIPERBAIKI (zIndex & elevation)
  avatarCameraButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: COLORS.surface,
    zIndex: 10, 
    elevation: 10,
  },
  changePhotoText: { textAlign: 'center', color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  label: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600', marginBottom: 8, marginTop: 4 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  charCount: { fontSize: 12, color: COLORS.textMuted },
  
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
  },
  inputRowDisabled: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    opacity: 0.7,
  },
  inputFlex: { flex: 1, fontSize: 15, color: COLORS.textPrimary },
  inputDisabledText: { flex: 1, fontSize: 15, color: COLORS.textMuted },
  usernamePrefix: { fontSize: 15, color: COLORS.primary, fontWeight: '700' },
  bioInput: {
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.textPrimary,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    marginTop: 8,
    ...SHADOW.card,
  },
  saveButtonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  cancelButton: { alignItems: 'center', paddingVertical: 16, backgroundColor: COLORS.bgSubtle, borderRadius: RADIUS.md },
  cancelButtonText: { color: COLORS.textSecondary, fontWeight: '700', fontSize: 15 },
});