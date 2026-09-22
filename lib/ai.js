// src/lib/ai.js
// Helper untuk memanggil Lamora AI Worker (proxy ke Groq)

const WORKER_URL = 'https://lamora-ai-proxy.aeyoursky.workers.dev';

/**
 * Fungsi dasar: kirim messages ke AI, terima balasan teks.
 * @param {Array<{role: 'system'|'user'|'assistant', content: string}>} messages
 * @param {{ model?: string, temperature?: number, max_tokens?: number }} options
 * @returns {Promise<string>} teks balasan AI
 */
export async function askAI(messages, options = {}) {
  try {
    const response = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: options.model || 'openai/gpt-oss-120b',
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.max_tokens ?? 1024,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Worker error ${response.status}: ${errText}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('Respons AI kosong atau format tidak dikenali');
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

  return askAI(messages, { temperature: 0.7, max_tokens: 800 });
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

  return askAI(messages, { temperature: 0.4, max_tokens: 600 });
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

  const raw = await askAI(messages, { temperature: 0.5, max_tokens: 1200 });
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

  const raw = await askAI(messages, { temperature: 0.5, max_tokens: 1000 });
  const cleaned = raw.replace(/```json|```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch (e) {
    console.error('[generateFlashcards] Gagal parse JSON:', cleaned);
    throw new Error('AI mengembalikan format flashcard yang tidak valid');
  }
}