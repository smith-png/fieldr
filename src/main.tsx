import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import '@fontsource/dm-sans/latin-300.css';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-400-italic.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/syne/latin-500.css';
import '@fontsource/syne/latin-600.css';
import '@fontsource/syne/latin-700.css';
import '@fontsource/syne/latin-800.css';
import '@fontsource/dotgothic16/latin-400.css';
import './index.css';
import {initRegistrationStatusStore} from './lib/registrationStatusStore';
import {installPreloadErrorHandler} from './lib/lazyWithRetry';
import {prefetchPageContentForPath} from './lib/pageContent';

const LEGACY_SW_CLEANUP_KEY = 'fieldr_legacy_sw_cleaned_v1';

async function cleanupLegacyServiceWorkers(): Promise<void> {
  try {
    if (
      typeof window !== 'undefined' &&
      window.localStorage.getItem(LEGACY_SW_CLEANUP_KEY) === '1'
    ) {
      return;
    }
  } catch {
    // Ignore localStorage read errors in restricted environments
  }

  try {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof navigator.serviceWorker.getRegistrations === 'function'
    ) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((registration) =>
          registration.unregister().catch(() => false)
        )
      );
    }
  } catch {
    // Ignore service worker cleanup errors in restricted environments
  }

  try {
    if (
      typeof window !== 'undefined' &&
      'caches' in window &&
      typeof window.caches.keys === 'function'
    ) {
      const cacheKeys = await window.caches.keys();
      await Promise.all(
        cacheKeys.map((key) => window.caches.delete(key).catch(() => false))
      );
    }
  } catch {
    // Ignore Cache Storage cleanup errors in restricted environments
  }

  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LEGACY_SW_CLEANUP_KEY, '1');
    }
  } catch {
    // Ignore localStorage write errors in restricted environments
  }
}

installPreloadErrorHandler();
void cleanupLegacyServiceWorkers();
initRegistrationStatusStore();
prefetchPageContentForPath(window.location.pathname);

createRoot(document.getElementById('root')!).render(<App />);
