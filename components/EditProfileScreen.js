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
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT } from '../lib/i18n';

export default function EditProfileScreen({ profile, email, onClose, onSaved }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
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
      Alert.alert(t('profile.permTitle'), t('profile.permMsg'));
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
      Alert.alert(t('common.failed'), t('profile.uploadFailed') + (e?.message || ''));
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSave() {
    if (!fullName.trim()) {
      Alert.alert(t('common.failed'), t('profile.nameEmpty'));
      return;
    }
    if (!username.trim()) {
      Alert.alert(t('common.failed'), t('profile.usernameEmpty'));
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
        Alert.alert(t('common.failed'), t('profile.usernameTaken'));
      } else {
        Alert.alert(t('common.failed'), t('profile.saveFailed'));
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
            <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('profile.title')}</Text>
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
              <Text style={styles.changePhotoText}>{t('profile.changePhoto')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="person-outline" size={18} color={T.primary} />
              <Text style={styles.sectionTitle}>{t('profile.personal')}</Text>
            </View>

            <Text style={styles.label}>{t('profile.fullName')}</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.inputFlex}
                value={fullName}
                onChangeText={setFullName}
                placeholder={t('profile.fullNamePh')}
                placeholderTextColor={T.textMuted}
              />
              <Ionicons name="pencil-outline" size={18} color={T.textMuted} />
            </View>

            <Text style={styles.label}>{t('profile.username')}</Text>
            <View style={styles.inputRow}>
              <Text style={styles.usernamePrefix}>@</Text>
              <TextInput
                style={styles.inputFlex}
                value={username}
                onChangeText={(t) => setUsername(t.replace(/[^a-z0-9._]/gi, ''))}
                placeholder="username"
                placeholderTextColor={T.textMuted}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.labelRow}>
              <Text style={styles.label}>{t('profile.bio')}</Text>
              <Text style={styles.charCount}>{bio.length} / 150</Text>
            </View>
            <TextInput
              style={styles.bioInput}
              value={bio}
              onChangeText={(t) => setBio(t.slice(0, 150))}
              placeholder={t('profile.bioPh')}
              placeholderTextColor={T.textMuted}
              multiline
              maxLength={150}
            />
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Ionicons name="mail-outline" size={18} color={T.primary} />
              <Text style={styles.sectionTitle}>{t('profile.contact')}</Text>
            </View>

            <Text style={styles.label}>{t('profile.email')}</Text>
            <View style={styles.inputRowDisabled}>
              <Ionicons name="mail-outline" size={18} color={T.textMuted} />
              <Text style={styles.inputDisabledText}>{email}</Text>
            </View>

            <Text style={styles.label}>{t('profile.phone')}</Text>
            <View style={styles.inputRow}>
              <Ionicons name="call-outline" size={18} color={T.primary} />
              <TextInput
                style={styles.inputFlex}
                value={phone}
                onChangeText={setPhone}
                placeholder="+62 8xx-xxxx-xxxx"
                placeholderTextColor={T.textMuted}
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
                <Text style={styles.saveButtonText}>{t('profile.save')}</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelButton} onPress={onClose} activeOpacity={0.7}>
            <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (T) => ({
  screen: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.bgSubtle },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  
  scrollContent: { paddingHorizontal: 20, paddingTop: 8, gap: 16 },
  card: {
    backgroundColor: T.surface,
    borderRadius: RADIUS.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: T.borderSoft,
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
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden', 
    borderWidth: 3,
    borderColor: T.surface,
    ...SHADOW.card,
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarFallbackText: { color: '#fff', fontWeight: '800', fontSize: T.fs(36) },
  
  // INI BAGIAN YANG DIPERBAIKI (zIndex & elevation)
  avatarCameraButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: T.surface,
    zIndex: 10, 
    elevation: 10,
  },
  changePhotoText: { textAlign: 'center', color: T.primary, fontWeight: '700', fontSize: T.fs(14) },
  
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: T.fs(16), fontWeight: '800', color: T.textPrimary },
  label: { fontSize: T.fs(13), color: T.textSecondary, fontWeight: '600', marginBottom: 8, marginTop: 4 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  charCount: { fontSize: T.fs(12), color: T.textMuted },
  
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
  },
  inputRowDisabled: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    opacity: 0.7,
  },
  inputFlex: { flex: 1, fontSize: T.fs(15), color: T.textPrimary },
  inputDisabledText: { flex: 1, fontSize: T.fs(15), color: T.textMuted },
  usernamePrefix: { fontSize: T.fs(15), color: T.primary, fontWeight: '700' },
  bioInput: {
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: T.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: T.fs(15),
    color: T.textPrimary,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: T.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 16,
    marginTop: 8,
    ...SHADOW.card,
  },
  saveButtonText: { color: '#fff', fontWeight: '700', fontSize: T.fs(16) },
  cancelButton: { alignItems: 'center', paddingVertical: 16, backgroundColor: T.bgSubtle, borderRadius: RADIUS.md },
  cancelButtonText: { color: T.textSecondary, fontWeight: '700', fontSize: T.fs(15) },
});