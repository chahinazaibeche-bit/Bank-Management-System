import { useCallback, useEffect, useState } from 'react';
import { get } from '../services/api';

/** Loads a GET endpoint; reload() refreshes it after a change so the UI updates immediately. */
export function useApi(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setData(await get(path));
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => { setLoading(true); reload(); }, [reload]);
  return { data, error, loading, reload };
}
