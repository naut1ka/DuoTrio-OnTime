import { useEffect, useState } from 'react';

export default function useRetryCountdown(error) {
  const wait = error && error.retryAfter ? error.retryAfter : 0;
  const [left, setLeft] = useState(wait);
  useEffect(() => {
    setLeft(wait);
    if (!wait) return undefined;
    const timer = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          clearInterval(timer);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [error, wait]);
  return left;
}
