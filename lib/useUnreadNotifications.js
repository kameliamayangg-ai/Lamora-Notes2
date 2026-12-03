import { useState, useEffect } from 'react';
import { supabase } from './supabase';

/**
 * Jumlah notifikasi yang belum dibaca, diperbarui otomatis lewat real-time.
 *   const unread = useUnreadNotifications();
 * Taruh file ini di folder lib/.
 */
export function useUnreadNotifications() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    let channel;

    async function refresh(userId) {
      const { count: c, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_read', false);
      if (alive && !error) setCount(c || 0);
    }

    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !alive) return;
      await refresh(user.id);
      // nama channel unik: komponen ini bisa dipakai di beberapa layar sekaligus
      const name = `notif-count-${user.id}-${Math.random().toString(36).slice(2)}`;
      channel = supabase
        .channel(name)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
          () => refresh(user.id)
        )
        .subscribe();
    })();

    return () => {
      alive = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  return count;
}