import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/header.css';
import '../styles/preloader.css';
import './styles/story.css';
import './styles/residences.css';
import './styles/walk.css';
import App from './App.jsx';

// a hot update of the engine would start a second renderer on the same canvas: reload the page instead (the interface in ui/ is swapped in place)
if (import.meta.hot) import.meta.hot.on('vite:beforeUpdate', ({ updates }) => { if (updates.some((u) => u.type === 'js-update' && !u.path.includes('/ui/'))) location.reload(); });

createRoot(document.getElementById('root')).render(<App />);
