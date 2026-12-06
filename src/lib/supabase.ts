import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be defined in your environment.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: async (url, options) => {
      let urlStr = '';
      if (typeof url === 'string') {
        urlStr = url;
      } else if (url instanceof URL) {
        urlStr = url.toString();
      } else if (url && typeof url === 'object' && 'url' in url) {
        urlStr = String((url as Request).url);
      } else {
        urlStr = String(url);
      }

      const isTargetAuth =
        urlStr.includes('/auth/v1/signup') ||
        (urlStr.includes('/auth/v1/token') && urlStr.includes('grant_type=password'));

      if (!isTargetAuth) {
        return fetch(url, options);
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      let signal = controller.signal;
      let abortListener: (() => void) | null = null;

      if (options?.signal) {
        const existingSignal = options.signal;
        if (existingSignal.aborted) {
          controller.abort();
        } else {
          abortListener = () => controller.abort();
          existingSignal.addEventListener('abort', abortListener, { once: true });
        }
      }

      try {
        return await fetch(url, { ...options, signal });
      } finally {
        clearTimeout(timeoutId);
        if (options?.signal && abortListener) {
          try {
            options.signal.removeEventListener('abort', abortListener);
          } catch {
            // ignore cleanup errors
          }
        }
      }
    },
  },
});
