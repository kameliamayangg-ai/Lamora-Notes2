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
import { COLORS, RADIUS, FONT, SHADOW } from '../lib/theme';

let idCounter = 0;
const nextId = () => `msg-${Date.now()}-${idCounter++}`;

export default function ChatScreen({ onNavigate }) {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState([
    {
      id: nextId(),
      role: 'assistant',
      content:
        'Halo! 👋 Aku siap membantumu mengolah catatan, membuat ringkasan, atau menjawab pertanyaan risetmu hari ini. Mau mulai dari mana?',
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

        const reply = await chatWithAI(text, history);

        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: 'assistant', content: reply },
        ]);
      } catch (error) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'assistant',
            content:
              'Maaf, aku sedang tidak bisa merespons. Coba lagi sebentar lagi ya. 🙏',
            isError: true,
          },
        ]);
      } finally {
        setIsTyping(false);
        scrollToBottom();
      }
    },
    [input, isTyping, messages]
  );

  const quickActions = [
    { label: '💡 Ringkas poin penting rapat', prompt: 'Ringkas poin penting dari catatan rapat terbaru saya.' },
    { label: '📝 Buat draf email tindak lanjut', prompt: 'Buatkan draf email tindak lanjut dari hasil rapat terakhir.' },
  ];

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowAI]}>
        <View
          style={[
            styles.bubble,
            isUser ? styles.bubbleUser : styles.bubbleAI,
            item.isError && { borderColor: COLORS.danger, borderWidth: 1 },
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
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Lamora AI</Text>
          <Text style={styles.headerSubtitle}>● Asisten Produktivitas</Text>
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
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.typingText}>Lamora AI sedang mengetik...</Text>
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
            placeholder="Tanyakan apa saja ke Lamora..."
            placeholderTextColor={COLORS.textMuted}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgSubtle },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSoft,
  },
  iconButton: { 
    width: 40, 
    height: 40, 
    borderRadius: 20, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  headerCenter: { alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  headerSubtitle: { fontSize: 12, color: COLORS.primary, fontWeight: '600', marginTop: 2 },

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
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
    ...SHADOW.card,
  },
  bubbleAI: {
    backgroundColor: COLORS.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    ...SHADOW.card,
  },
  textUser: { color: '#FFFFFF', fontSize: 15, lineHeight: 22 },
  textAI: { color: COLORS.textPrimary, fontSize: 15, lineHeight: 22 },

  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 8,
  },
  typingText: { fontSize: 13, color: COLORS.textSecondary, marginLeft: 6 },

  quickActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 10,
  },
  quickActionChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  quickActionText: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSoft,
    gap: 12,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 15,
    color: COLORS.textPrimary,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
  },
  sendButton: {
    backgroundColor: COLORS.primary,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.card,
  },
});