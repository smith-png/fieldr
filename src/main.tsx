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

installPreloadErrorHandler();
initRegistrationStatusStore();
prefetchPageContentForPath(window.location.pathname);

createRoot(document.getElementById('root')!).render(<App />);
