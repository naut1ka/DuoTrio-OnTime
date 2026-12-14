import { useCallback, useEffect, useRef, useState } from 'react';

const IDLE = { status: 'idle', data: null, error: null };

export default function useRequest() {
  const [state, setState] = useState(IDLE);
  const requestId = useRef(0);

  useEffect(() => () => {
    requestId.current += 1;
  }, []);

  const run = useCallback(async (fn) => {
    const id = ++requestId.current;
    setState({ status: 'loading', data: null, error: null });
    try {
      const data = await fn();
      if (id !== requestId.current) return;
      setState({ status: 'ready', data, error: null });
    } catch (error) {
      if (id !== requestId.current) return;
      setState({ status: 'error', data: null, error });
    }
  }, []);

  const reset = useCallback(() => {
    requestId.current += 1;
    setState(IDLE);
  }, []);

  return { ...state, loading: state.status === 'loading', run, reset };
}
