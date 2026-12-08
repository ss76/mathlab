import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.__PRISTINE_DOCUMENT_HTML__ = `<!doctype html>\n${document.documentElement.outerHTML}`;
}

createRoot(document.getElementById('root')!).render(<App />);
