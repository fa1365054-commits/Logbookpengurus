import { useCallback, useEffect, useState } from 'react';
import { getOfflineQueue, subscribeToOfflineQueue } from '../utils/offlineQueue';

export default function useOfflineQueue(ownerId) {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const currentItems = ownerId ? await getOfflineQueue(ownerId) : [];
      setItems(currentItems.map(({ payload, ...item }) => {
        if (!payload || !Object.hasOwn(payload, 'poin')) return { ...item, payload };
        const { poin, ...safePayload } = payload;
        return { ...item, payload: safePayload };
      }));
      setError('');
    } catch (reason) {
      setError(reason.message || 'Antrean offline tidak dapat dibaca.');
    }
  }, [ownerId]);

  useEffect(() => {
    const updateNetwork = () => setOnline(navigator.onLine);
    const unsubscribe = subscribeToOfflineQueue(() => {
      updateNetwork();
      void refresh();
    });
    void refresh();
    return unsubscribe;
  }, [refresh]);

  return { online, items, count: items.length, error, refresh };
}
