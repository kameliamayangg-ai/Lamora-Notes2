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

// Warna dasar tema Lamora (sama dengan HomeScreen)
const COLORS = {
  primary: '#8B6FD1',
  primaryLight: '#EDE4FA',
  background: '#F3EBFF',
  bubbleUser: '#8B6FD1',
  bubbleAI: '#FFFFFF',
  textDark: '#3A2E5C',
  textLight: '#A794D1',
  border: '#EDE4FA',
};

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
        // Riwayat chat untuk konteks (maks 10 pesan terakhir, tanpa pesan sambutan)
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
            item.isError && styles.bubbleErrorBorder,
          ]}
        >
          <Text style={isUser ? styles.textUser : styles.textAI}>{item.content}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('Home')} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={COLORS.textDark} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Lamora AI</Text>
          <Text style={styles.headerSubtitle}>● Asisten Produktivitas & Riset</Text>
        </View>
        <View style={{ width: 22 }} />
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

        {/* Quick actions - tampil hanya di awal percakapan */}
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
        <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TextInput
            style={styles.input}
            placeholder="Tanyakan apa saja ke Lamora..."
            placeholderTextColor={COLORS.textLight}
            value={input}
            onChangeText={setInput}
            multiline
            editable={!isTyping}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!input.trim() || isTyping) && styles.sendButtonDisabled]}
            onPress={() => sendMessage()}
            disabled={!input.trim() || isTyping}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-up" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerCenter: { alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textDark },
  headerSubtitle: { fontSize: 12, color: COLORS.primary, marginTop: 2 },

  chatList: { padding: 16, paddingBottom: 8 },
  bubbleRow: { marginBottom: 12, flexDirection: 'row' },
  bubbleRowUser: { justifyContent: 'flex-end' },
  bubbleRowAI: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '80%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    backgroundColor: COLORS.bubbleUser,
    borderBottomRightRadius: 4,
  },
  bubbleAI: {
    backgroundColor: COLORS.bubbleAI,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleErrorBorder: { borderColor: '#F5A3A3' },
  textUser: { color: '#FFFFFF', fontSize: 15, lineHeight: 21 },
  textAI: { color: COLORS.textDark, fontSize: 15, lineHeight: 21 },

  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  typingText: { fontSize: 12, color: COLORS.textLight, marginLeft: 6 },

  quickActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  quickActionChip: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  quickActionText: { color: COLORS.primary, fontSize: 12, fontWeight: '600' },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.textDark,
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: COLORS.primary,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.4 },
});