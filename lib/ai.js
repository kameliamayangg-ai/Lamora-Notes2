// src/lib/ai.js
// Helper untuk memanggil Lamora AI Worker (proxy ke Groq).
// Setiap permintaan membawa token login Supabase (Authorization: Bearer ...).
// Kuota harian dihitung di server (Worker -> consume_quota), bukan di aplikasi.

import { supabase } from './supabase';

const WORKER_URL = 'https://lamora-ai-proxy.aeyoursky.workers.dev';

/** Dilempar saat kuota harian paket gratis habis (HTTP 429 dari Worker). */
export class QuotaError extends Error {
  constructor(info = {}) {
    super('quota_exceeded');
    this.name = 'QuotaError';
    this.quota = true; // sama dengan pola e?.quota yang sudah dipakai di layar lain
    this.feature = info.feature;
    this.used = info.used;
    this.limit = info.limit;
  }
}

async function getToken() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Belum login');
  return session.access_token;
}

/**
 * Fungsi dasar: kirim messages ke AI, terima balasan teks.
 * @param {Array<{role: 'system'|'user'|'assistant', content: string}>} messages
 * @param {{ model?: string, temperature?: number, max_tokens?: number, feature?: 'ai_chat'|'ai_summary' }} options
 * @returns {Promise<string>} teks balasan AI
 */
export async function askAI(messages, options = {}) {
  try {
    const token = await getToken();

    const response = await fetch(WORKER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        model: options.model || 'openai/gpt-oss-120b',
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.max_tokens ?? 1024,
        feature: options.feature || 'ai_chat',
      }),
    });

    if (response.status === 429) {
      const info = await response.json().catch(() => ({}));
      throw new QuotaError(info);
    }

    if (response.status === 403) {
      const err = new Error('premium_required');
      err.premium = true;
      throw err;
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Worker error ${response.status}: ${errText}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;

    if (!content) {
      const reason = data?.choices?.[0]?.finish_reason;
      console.warn('[askAI] content kosong, finish_reason:', reason);
      throw new Error(
        reason === 'length'
          ? 'Jawaban AI terpotong (batas token habis)'
          : 'Respons AI kosong atau format tidak dikenali'
      );
    }

    return content.trim();
  } catch (error) {
    console.error('[askAI] Gagal memanggil AI:', error);
    throw error;
  }
}

/**
 * Chat dengan AI, dengan riwayat percakapan.
 * @param {string} userMessage - pesan baru dari user
 * @param {Array<{role: string, content: string}>} history - riwayat chat sebelumnya
 * @param {string} [systemPrompt] - instruksi peran AI (opsional)
 */
export async function chatWithAI(userMessage, history = [], systemPrompt) {
  const messages = [
    {
      role: 'system',
      content:
        systemPrompt ||
        'Kamu adalah Lamora AI, asisten produktivitas dan riset yang ramah, ringkas, dan membantu. Jawab dalam Bahasa Indonesia kecuali diminta lain.',
    },
    ...history,
    { role: 'user', content: userMessage },
  ];

  return askAI(messages, { temperature: 0.7, max_tokens: 800, feature: 'ai_chat' });
}

/**
 * Ringkas isi catatan.
 * @param {string} content - isi catatan yang mau diringkas
 */
export async function summarizeNote(content) {
  const messages = [
    {
      role: 'system',
      content:
        'Kamu adalah asisten yang meringkas catatan menjadi poin-poin singkat, jelas, dan actionable. Gunakan Bahasa Indonesia.',
    },
    {
      role: 'user',
      content: `Ringkas catatan berikut menjadi poin-poin utama dan (jika ada) daftar to-do:\n\n${content}`,
    },
  ];

  return askAI(messages, { temperature: 0.4, max_tokens: 600, feature: 'ai_summary' });
}

/**
 * Generate kuis dari isi catatan. Mengembalikan array soal (JSON).
 * @param {string} content
 * @param {number} count - jumlah soal (default 5)
 */
export async function generateQuiz(content, count = 5) {
  const messages = [
    {
      role: 'system',
      content:
        'Kamu adalah pembuat kuis. Balas HANYA dengan JSON array, tanpa teks lain, tanpa markdown code fence. ' +
        'Format setiap soal: {"question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "..."}',
    },
    {
      role: 'user',
      content: `Buat ${count} soal pilihan ganda dari catatan berikut:\n\n${content}`,
    },
  ];

  const raw = await askAI(messages, { temperature: 0.5, max_tokens: 1200, feature: 'ai_summary' });
  const cleaned = raw.replace(/```json|```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch (e) {
    console.error('[generateQuiz] Gagal parse JSON:', cleaned);
    throw new Error('AI mengembalikan format kuis yang tidak valid');
  }
}

/**
 * Generate flashcard dari isi catatan. Mengembalikan array {front, back}.
 * @param {string} content
 * @param {number} count - jumlah kartu (default 8)
 */
export async function generateFlashcards(content, count = 8) {
  const messages = [
    {
      role: 'system',
      content:
        'Kamu adalah pembuat flashcard belajar. Balas HANYA dengan JSON array, tanpa teks lain, tanpa markdown code fence. ' +
        'Format setiap kartu: {"front": "istilah/pertanyaan", "back": "penjelasan/jawaban singkat"}',
    },
    {
      role: 'user',
      content: `Buat ${count} flashcard dari catatan berikut:\n\n${content}`,
    },
  ];

  const raw = await askAI(messages, { temperature: 0.5, max_tokens: 1000, feature: 'ai_summary' });
  const cleaned = raw.replace(/```json|```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch (e) {
    console.error('[generateFlashcards] Gagal parse JSON:', cleaned);
    throw new Error('AI mengembalikan format flashcard yang tidak valid');
  }
}

/**
 * Buat mind map (pohon ide) dari isi catatan. Mengembalikan objek bersarang:
 * { title: string, children?: [{ title, children? }] }
 * @param {string} content
 */
export async function generateMindMap(content) {
  const messages = [
    {
      role: 'system',
      content:
        'Kamu adalah pembuat mind map. Balas HANYA dengan satu JSON object, tanpa teks lain, tanpa markdown code fence. ' +
        'Format: {"title":"topik utama","children":[{"title":"cabang","children":[{"title":"sub-cabang"}]}]}. ' +
        'Aturan: maksimal 3 tingkat di bawah topik utama, maksimal 6 cabang per node, judul setiap node maksimal 40 karakter. ' +
        'Gunakan bahasa yang sama dengan catatan.',
    },
    {
      role: 'user',
      content: `Buat mind map dari catatan berikut:\n\n${content}`,
    },
  ];

  const raw = await askAI(messages, { temperature: 0.4, max_tokens: 3000, feature: 'mindmap' });
  const cleaned = raw.replace(/```json|```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  try {
    const tree = JSON.parse(cleaned.slice(start, end + 1));
    if (!tree || typeof tree.title !== 'string') throw new Error('bentuk tidak valid');
    return tree;
  } catch (e) {
    console.error('[generateMindMap] Gagal parse JSON:', cleaned);
    throw new Error('AI mengembalikan format mind map yang tidak valid');
  }
}

/**
 * Transkripsi satu voice note (khusus Premium, dicek di server).
 * @param {string} path - path file di bucket note-media, mis. "<user_id>/1733-voice-1733.m4a"
 * @param {{ noteId?: string|number, language?: string }} [opts]
 * @returns {Promise<{id: string, text: string, audio_path: string}>} baris transkrip
 */
export async function transcribeAudio(path, opts = {}) {
  const token = await getToken();

  const response = await fetch(`${WORKER_URL}/transcribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      path,
      note_id: opts.noteId ?? null,
      language: opts.language,
    }),
  });

  if (response.status === 403) {
    const err = new Error('premium_required');
    err.premium = true;
    throw err;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Transkripsi gagal (${response.status})`);
  return data;
}