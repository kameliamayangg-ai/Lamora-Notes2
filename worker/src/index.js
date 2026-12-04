// Cloudflare Worker: login + quota + Premium + transcription + Midtrans payments.
//
// Secrets/variables:
//   GROQ_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY
//   MIDTRANS_SERVER_KEY (Secret)
//   MIDTRANS_IS_PRODUCTION (Text: "false" for Sandbox, "true" for Production)
//   SUPABASE_SERVICE_ROLE_KEY (Secret; webhook/order updates only)

const ALLOWED_MODELS = ["openai/gpt-oss-120b"];
const MAX_TOKENS_CAP = 3000;
const MAX_INPUT_CHARS = 60000;
const QUOTA_FEATURES = ["ai_chat", "ai_summary"];
const PREMIUM_FEATURES = ["mindmap"];
const TRANSCRIBE_MODEL = "whisper-large-v3-turbo";
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const AUDIO_BUCKET = "note-media";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function sbHeaders(env, token) {
  return {
    apikey: env.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

function serviceHeaders(env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY || "";
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_secret_")) headers.Authorization = `Bearer ${key}`;
  return headers;
}

async function getUser(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;

  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: env.SUPABASE_ANON_KEY },
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? { id: user.id, email: user.email || null, token } : null;
}

async function isPremium(env, user) {
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/v_user_premium?select=is_premium&user_id=eq.${user.id}&limit=1`,
    { headers: sbHeaders(env, user.token) }
  );
  if (!response.ok) return false;
  const rows = await response.json();
  return rows?.[0]?.is_premium === true;
}

async function consumeQuota(env, user, feature) {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/consume_quota`, {
    method: "POST",
    headers: sbHeaders(env, user.token),
    body: JSON.stringify({ p_feature: feature }),
  });
  if (!response.ok) return { error: true };
  return response.json();
}

/* ---------------------------- CHAT / AI TEKS ---------------------------- */

async function handleChat(request, env, user) {
  const body = await request.json();
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return json({ error: "messages wajib diisi" }, 400);
  }
  if (JSON.stringify(body.messages).length > MAX_INPUT_CHARS) {
    return json({ error: "Input terlalu panjang" }, 413);
  }

  if (PREMIUM_FEATURES.includes(body.feature)) {
    if (!(await isPremium(env, user))) return json({ error: "premium_required" }, 403);
  } else {
    const feature = QUOTA_FEATURES.includes(body.feature) ? body.feature : "ai_chat";
    const quota = await consumeQuota(env, user, feature);
    if (quota.error) return json({ error: "Gagal memeriksa kuota" }, 502);
    if (!quota.allowed) {
      return json(
        { error: "quota_exceeded", feature, used: quota.used, limit: quota.limit },
        429
      );
    }
  }

  const model = ALLOWED_MODELS.includes(body.model) ? body.model : ALLOWED_MODELS[0];
  const maxTokens = Math.min(Number(body.max_tokens) || 1024, MAX_TOKENS_CAP);
  const temperature = Math.min(Math.max(Number(body.temperature ?? 0.7), 0), 1.5);

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GROQ_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, messages: body.messages, temperature, max_tokens: maxTokens }),
  });
  const data = await response.json();
  return json(data, response.status);
}

/* ------------------------------ TRANSKRIP ------------------------------- */

async function handleTranscribe(request, env, user) {
  if (!(await isPremium(env, user))) return json({ error: "premium_required" }, 403);

  const body = await request.json();
  const path = String(body.path || "");
  if (!path.startsWith(`${user.id}/`) || path.includes("..") || path.length > 300) {
    return json({ error: "Path audio tidak valid" }, 400);
  }

  const existing = await fetch(
    `${env.SUPABASE_URL}/rest/v1/transcripts?select=*&audio_path=eq.${encodeURIComponent(path)}&limit=1`,
    { headers: sbHeaders(env, user.token) }
  );
  if (existing.ok) {
    const rows = await existing.json();
    if (rows?.[0]) return json(rows[0]);
  }

  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const audio = await fetch(
    `${env.SUPABASE_URL}/storage/v1/object/public/${AUDIO_BUCKET}/${encoded}`
  );
  if (!audio.ok) return json({ error: "Audio tidak ditemukan" }, 404);
  if (Number(audio.headers.get("content-length") || 0) > MAX_AUDIO_BYTES) {
    return json({ error: "Audio terlalu besar" }, 413);
  }
  const blob = await audio.blob();
  if (blob.size > MAX_AUDIO_BYTES) return json({ error: "Audio terlalu besar" }, 413);

  const form = new FormData();
  form.append("file", blob, "audio.m4a");
  form.append("model", TRANSCRIBE_MODEL);
  form.append("response_format", "verbose_json");
  if (/^[a-z]{2}$/.test(String(body.language || ""))) {
    form.append("language", body.language);
  }

  const groqResponse = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` },
    body: form,
  });
  if (!groqResponse.ok) return json({ error: "Transkripsi gagal" }, 502);
  const result = await groqResponse.json();
  const text = String(result.text || "").trim();
  if (!text) return json({ error: "Tidak ada ucapan terdeteksi" }, 422);

  const insertResponse = await fetch(`${env.SUPABASE_URL}/rest/v1/transcripts`, {
    method: "POST",
    headers: { ...sbHeaders(env, user.token), Prefer: "return=representation" },
    body: JSON.stringify({
      user_id: user.id,
      note_id: body.note_id ? String(body.note_id) : null,
      audio_path: path,
      text,
      language: result.language || null,
      duration_seconds: result.duration || null,
    }),
  });
  if (!insertResponse.ok) return json({ text, saved: false });
  const rows = await insertResponse.json();
  return json(rows[0]);
}

/* ------------------------------- MIDTRANS ------------------------------- */

function midtransUrls(env) {
  const production = String(env.MIDTRANS_IS_PRODUCTION).toLowerCase() === "true";
  return {
    snap: production
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions",
    api: production ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com",
  };
}

const midtransAuth = (env) => "Basic " + btoa(`${env.MIDTRANS_SERVER_KEY}:`);

async function sha512Hex(value) {
  const buffer = await crypto.subtle.digest("SHA-512", new TextEncoder().encode(value));
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

async function markOrder(env, orderId, status, allowFromPaid = false) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("SUPABASE_SERVICE_ROLE_KEY belum disetel; order tidak dapat diperbarui");
    return;
  }

  const filter = allowFromPaid ? "" : "&status=neq.paid";
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}${filter}`,
    {
      method: "PATCH",
      headers: { ...serviceHeaders(env), Prefer: "return=minimal" },
      body: JSON.stringify({ status, updated_at: new Date().toISOString() }),
    }
  );
  if (!response.ok) {
    console.error("Gagal memperbarui status order", {
      status: response.status,
      orderId,
    });
  }
}

async function handleMidtransCreate(request, env, user) {
  if (!env.MIDTRANS_SERVER_KEY) {
    console.error("MIDTRANS_SERVER_KEY belum disetel");
    return json({ error: "Konfigurasi pembayaran belum lengkap" }, 500);
  }

  const body = await request.json();
  const planId = String(body.plan_id || "").trim();
  if (!planId) return json({ error: "plan_id wajib diisi" }, 400);

  const rpc = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/create_order`, {
    method: "POST",
    headers: sbHeaders(env, user.token),
    body: JSON.stringify({ p_plan_id: planId }),
  });
  const rpcData = await rpc.json().catch(() => null);

  if (!rpc.ok || !rpcData) {
    console.error("Supabase create_order gagal", {
      status: rpc.status,
      message: rpcData?.message,
      details: rpcData?.details,
      hint: rpcData?.hint,
    });
    return json({ error: rpcData?.message || "Gagal membuat order" }, 400);
  }

  const order = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  const amount = Math.round(Number(order?.amount));
  const orderId = String(order?.order_id || "");
  const planName = String(order?.plan_name || "").trim();

  if (!orderId || !Number.isFinite(amount) || amount <= 0 || !planName) {
    console.error("Data hasil create_order tidak valid", {
      hasOrderId: Boolean(orderId),
      amount: order?.amount,
      hasPlanName: Boolean(planName),
    });
    return json({ error: "Data order tidak valid" }, 502);
  }

  const { snap } = midtransUrls(env);
  const midtransResponse = await fetch(snap, {
    method: "POST",
    headers: {
      Authorization: midtransAuth(env),
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      transaction_details: { order_id: orderId, gross_amount: amount },
      item_details: [
        { id: planId, price: amount, quantity: 1, name: planName.slice(0, 50) },
      ],
      ...(user.email ? { customer_details: { email: user.email } } : {}),
      expiry: { unit: "hours", duration: 24 },
    }),
  });
  const snapData = await midtransResponse.json().catch(() => ({}));

  if (!midtransResponse.ok || !snapData.token || !snapData.redirect_url) {
    console.error("Midtrans Snap gagal membuat transaksi", {
      status: midtransResponse.status,
      status_message: snapData.status_message,
      error_messages: snapData.error_messages,
    });
    await markOrder(env, orderId, "failed");
    return json({ error: "Gagal membuat transaksi pembayaran" }, 502);
  }

  return json({
    order_id: orderId,
    token: snapData.token,
    redirect_url: snapData.redirect_url,
  });
}

async function handleMidtransWebhook(request, env) {
  let notification;
  try {
    notification = await request.json();
  } catch {
    return json({ error: "Bad request" }, 400);
  }

  const orderId = String(notification.order_id || "");
  const statusCode = String(notification.status_code || "");
  const gross = String(notification.gross_amount || "");
  const signature = String(notification.signature_key || "");
  if (!orderId || !signature || !env.MIDTRANS_SERVER_KEY) {
    return json({ error: "Bad request" }, 400);
  }

  const expected = await sha512Hex(
    orderId + statusCode + gross + env.MIDTRANS_SERVER_KEY
  );
  if (!safeEqual(expected, signature)) return json({ error: "Invalid signature" }, 403);

  const { api } = midtransUrls(env);
  const statusResponse = await fetch(
    `${api}/v2/${encodeURIComponent(orderId)}/status`,
    { headers: { Authorization: midtransAuth(env), Accept: "application/json" } }
  );
  if (!statusResponse.ok) return json({ error: "Gagal memverifikasi status" }, 502);

  const transaction = await statusResponse.json();
  if (String(transaction.status_code) === "404" || transaction.order_id !== orderId) {
    return json({ ok: true, ignored: true });
  }

  const transactionStatus = transaction.transaction_status;
  const fraudStatus = transaction.fraud_status;

  if (
    transactionStatus === "settlement" ||
    (transactionStatus === "capture" && fraudStatus === "accept")
  ) {
    if (!env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error("SUPABASE_SERVICE_ROLE_KEY belum disetel untuk webhook");
      return json({ error: "Konfigurasi webhook belum lengkap" }, 500);
    }

    const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/apply_paid_order`, {
      method: "POST",
      headers: serviceHeaders(env),
      body: JSON.stringify({
        p_order_id: orderId,
        p_gross_amount: Number(transaction.gross_amount),
        p_payment_type: transaction.payment_type || null,
        p_transaction_id: transaction.transaction_id || null,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      const message = String(error.message || "");
      if (message.includes("tidak ditemukan") || message.includes("Nominal")) {
        return json({ ok: true, ignored: true });
      }
      console.error("Gagal memproses pembayaran di Supabase", {
        status: response.status,
        message,
      });
      return json({ error: "Gagal memproses pembayaran" }, 500);
    }
    return json({ ok: true });
  }

  if (transactionStatus === "pending") return json({ ok: true });
  if (transactionStatus === "deny" || transactionStatus === "failure") {
    await markOrder(env, orderId, "failed");
  } else if (transactionStatus === "cancel") {
    await markOrder(env, orderId, "canceled");
  } else if (transactionStatus === "expire") {
    await markOrder(env, orderId, "expired");
  } else if (
    transactionStatus === "refund" ||
    transactionStatus === "partial_refund" ||
    transactionStatus === "chargeback"
  ) {
    await markOrder(env, orderId, "refunded", true);
  }
  return json({ ok: true });
}

/* -------------------------------- ROUTER -------------------------------- */

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

    try {
      const { pathname } = new URL(request.url);
      if (pathname === "/midtrans/webhook") {
        return await handleMidtransWebhook(request, env);
      }

      const user = await getUser(request, env);
      if (!user) return json({ error: "Unauthorized" }, 401);

      if (pathname === "/midtrans/create") {
        return await handleMidtransCreate(request, env, user);
      }
      if (pathname === "/transcribe") return await handleTranscribe(request, env, user);
      if (pathname === "/") return await handleChat(request, env, user);
      return json({ error: "Not found" }, 404);
    } catch (error) {
      console.error(
        "Unhandled Worker error",
        error instanceof Error ? error.message : String(error)
      );
      return json({ error: "Terjadi kesalahan di server" }, 500);
    }
  },
};
