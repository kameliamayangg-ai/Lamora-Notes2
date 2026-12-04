// lib/payments.js
// Pembayaran langganan lewat Worker (Midtrans Snap). Aplikasi tidak pernah memegang
// Server Key dan tidak pernah menulis status langganan: yang mengaktifkan Premium
// hanya webhook di server setelah pembayaran terbukti.

import { supabase } from './supabase';

// Sama dengan WORKER_URL di lib/ai.js
const WORKER_URL = 'https://lamora-ai-proxy.aeyoursky.workers.dev';

/**
 * Buat order untuk satu paket dan minta halaman pembayaran Snap.
 * @param {string} planId - id paket di subscription_plans (monthly / yearly / ...)
 * @returns {Promise<{order_id: string, token: string, redirect_url: string}>}
 */
export async function createMidtransOrder(planId) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Belum login');

  const response = await fetch(`${WORKER_URL}/midtrans/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ plan_id: planId }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.redirect_url) {
    throw new Error(data?.error || `Gagal membuat pembayaran (${response.status})`);
  }
  return data;
}

/**
 * Status order milik pengguna: 'pending' | 'paid' | 'failed' | 'expired' | 'canceled' | 'refunded'
 * (null kalau tidak ditemukan).
 */
export async function fetchOrderStatus(orderId) {
  const { data, error } = await supabase
    .from('orders')
    .select('status')
    .eq('order_id', orderId)
    .maybeSingle();
  if (error) {
    console.warn('Gagal membaca status order:', error.message);
    return null;
  }
  return data?.status ?? null;
}