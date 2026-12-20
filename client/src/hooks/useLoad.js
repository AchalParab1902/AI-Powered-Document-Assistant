import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiError } from '../api/client';

// Loads data for a page and keeps it up to date.
// load: async function; give it useCallback, because a new one loads again.
// events: names of window events after which to load again, without hiding
// what is on screen.
// Returns { data, loading, error, reload }. data stays while loading again;
// error is '' unless the last attempt failed.
export default function useLoad(load, events = []) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const latest = useRef(0);
  const eventNames = events.join();

  const run = useCallback(
    async ({ silent = false } = {}) => {
      latest.current += 1;
      const id = latest.current;
      if (!silent) setState((prev) => ({ ...prev, loading: true }));
      try {
        const data = await load();
        // Only the newest request counts, whichever answers last.
        if (id === latest.current) setState({ data, loading: false, error: '' });
      } catch (err) {
        if (id === latest.current) {
          // A refresh in the background that fails leaves the page as it is.
          setState((prev) => ({ ...prev, loading: false, error: silent && prev.data ? prev.error : getApiError(err).message }));
        }
      }
    },
    [load],
  );

  useEffect(() => {
    run();
    const refresh = () => run({ silent: true });
    const names = eventNames ? eventNames.split(',') : [];
    names.forEach((name) => window.addEventListener(name, refresh));
    return () => {
      latest.current += 1; // ignore answers that arrive after leaving
      names.forEach((name) => window.removeEventListener(name, refresh));
    };
  }, [run, eventNames]);

  return { ...state, reload: run };
}
