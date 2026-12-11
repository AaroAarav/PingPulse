import { useEffect, useRef } from 'react';

export default function usePolling(fn, intervalMs = 30000) {
  const savedFn = useRef(fn);

  useEffect(() => {
    savedFn.current = fn;
  }, [fn]);

  useEffect(() => {
    savedFn.current();

    const timerId = window.setInterval(() => {
      if (!document.hidden) {
        savedFn.current();
      }
    }, intervalMs);

    function handleVisibilityChange() {
      if (!document.hidden) {
        savedFn.current();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fn, intervalMs]);
}
