import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chatWithAI } from '../lib/ai';
import { RADIUS, SHADOW } from '../lib/theme';
import { useTheme, useThemedStyles } from '../lib/settings';
import { useT, useLocale } from '../lib/i18n';
import { showLimitAlert } from '../lib/premium';

let idCounter = 0;
const nextId = () => `msg-${Date.now()}-${idCounter++}`;

export default function ChatScreen({ onNavigate }) {
  const T = useTheme();
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const [messages, setMessages] = useState([
    {
      id: nextId(),
      role: 'assistant',
      content:
        t('chat.welcome'),
    },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const listRef = useRef(null);

  const scrollToBottom = () => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const sendMessage = useCallback(
    async (textOverride) => {
      const text = (textOverride ?? input).trim();
      if (!text || isTyping) return;

      const userMsg = { id: nextId(), role: 'user', content: text };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setIsTyping(true);
      scrollToBottom();

      try {
        const history = messages
          .slice(-10)
          .map(({ role, content }) => ({ role, content }));

        // Kuota harian paket gratis dihitung di server (Worker), bukan di sini.
        const reply = await chatWithAI(text, history);

        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: 'assistant', content: reply },
        ]);
      } catch (error) {
        if (error?.quota) {
          // Kuota harian habis: batalkan pesan ini, kembalikan teksnya ke kolom input
          setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
          setInput(text);
          showLimitAlert({
            key: 'aiChatPerDay',
            locale,
            onUpgrade: () => onNavigate && onNavigate('SettingsSubscription'),
          });
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: nextId(),
              role: 'assistant',
              content:
                t('chat.error'),
              isError: true,
            },
          ]);
        }
      } finally {
        setIsTyping(false);
        scrollToBottom();
      }
    },
    [input, isTyping, messages, t, locale, onNavigate]
  );

  const quickActions = [
    { label: t('chat.qa1'), prompt: t('chat.qa1Prompt') },
    { label: t('chat.qa2'), prompt: t('chat.qa2Prompt') },
  ];

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowAI]}>
        <View
          style={[
            styles.bubble,
            isUser ? styles.bubbleUser : styles.bubbleAI,
            item.isError && { borderColor: T.danger, borderWidth: 1 },
          ]}
        >
          <Text style={isUser ? styles.textUser : styles.textAI}>{item.content}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header dengan safe area yang diperbaiki */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Home')} activeOpacity={0.7} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={T.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Lamora AI</Text>
          <Text style={styles.headerSubtitle}>{t('chat.subtitle')}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.chatList}
          onContentSizeChange={scrollToBottom}
        />

        {isTyping && (
          <View style={styles.typingRow}>
            <ActivityIndicator size="small" color={T.primary} />
            <Text style={styles.typingText}>{t('chat.typing')}</Text>
          </View>
        )}

        {/* Quick actions */}
        {messages.length <= 1 && (
          <View style={styles.quickActionsRow}>
            {quickActions.map((qa) => (
              <TouchableOpacity
                key={qa.label}
                style={styles.quickActionChip}
                onPress={() => sendMessage(qa.prompt)}
                activeOpacity={0.7}
              >
                <Text style={styles.quickActionText}>{qa.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Input bar */}
        <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <TextInput
            style={styles.input}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={T.textMuted}
            value={input}
            onChangeText={setInput}
            multiline
            editable={!isTyping}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!input.trim() || isTyping) && { opacity: 0.4 }]}
            onPress={() => sendMessage()}
            disabled={!input.trim() || isTyping}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-up" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const makeStyles = (T) => ({
  container: { flex: 1, backgroundColor: T.bgSubtle },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.borderSoft,
  },
  iconButton: { 
    width: 40, 
    height: 40, 
    borderRadius: 20, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  headerCenter: { alignItems: 'center' },
  headerTitle: { fontSize: T.fs(18), fontWeight: '800', color: T.textPrimary },
  headerSubtitle: { fontSize: T.fs(12), color: T.primary, fontWeight: '600', marginTop: 2 },

  chatList: { padding: 20, paddingBottom: 10 },
  bubbleRow: { marginBottom: 16, flexDirection: 'row' },
  bubbleRowUser: { justifyContent: 'flex-end' },
  bubbleRowAI: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '85%',
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bubbleUser: {
    backgroundColor: T.primary,
    borderBottomRightRadius: 4,
    ...SHADOW.card,
  },
  bubbleAI: {
    backgroundColor: T.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: T.borderSoft,
    ...SHADOW.card,
  },
  textUser: { color: '#FFFFFF', fontSize: T.fs(15), lineHeight: T.fs(22) },
  textAI: { color: T.textPrimary, fontSize: T.fs(15), lineHeight: T.fs(22) },

  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 8,
  },
  typingText: { fontSize: T.fs(13), color: T.textSecondary, marginLeft: 6 },

  quickActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 10,
  },
  quickActionChip: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  quickActionText: { color: T.primary, fontSize: T.fs(13), fontWeight: '600' },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.borderSoft,
    gap: 12,
  },
  input: {
    flex: 1,
    backgroundColor: T.bgSubtle,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: T.fs(15),
    color: T.textPrimary,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: T.borderSoft,
  },
  sendButton: {
    backgroundColor: T.primary,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
});