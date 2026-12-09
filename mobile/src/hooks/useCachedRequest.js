import { useCallback, useEffect, useRef, useState } from 'react';
import { cachedCall } from '../services/cache';

const IDLE = { status: 'idle', result: null, error: null };

export default function useCachedRequest() {
  const [state, setState] = useState(IDLE);
  const requestId = useRef(0);
  const inflightKey = useRef(null);

  useEffect(() => () => {
    requestId.current += 1;
  }, []);

  const run = useCallback(async (key, fn, options) => {
    if (inflightKey.current === key) return;
    const id = ++requestId.current;
    inflightKey.current = key;
    setState({ status: 'loading', result: null, error: null });
    try {
      const result = await cachedCall(key, fn, options);
      if (id !== requestId.current) return;
      setState({ status: 'ready', result, error: null });
    } catch (error) {
      if (id !== requestId.current) return;
      setState({ status: 'error', result: null, error });
    } finally {
      if (id === requestId.current) inflightKey.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    requestId.current += 1;
    inflightKey.current = null;
    setState(IDLE);
  }, []);

  return { ...state, loading: state.status === 'loading', run, reset };
}
