import { useCallback, useEffect, useRef, useState } from 'react';

export default function useSingleFlight() {
  const busy = useRef(false);
  const mounted = useRef(true);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (task) => {
    if (busy.current) return undefined;
    busy.current = true;
    setRunning(true);
    try {
      return await task();
    } finally {
      busy.current = false;
      if (mounted.current) setRunning(false);
    }
  }, []);

  return [run, running];
}
