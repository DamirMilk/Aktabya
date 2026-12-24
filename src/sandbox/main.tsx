import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import '../styles.css';
import './sandbox.css';
import { Sandbox } from './Sandbox';

createRoot(document.getElementById('root')!).render(<Sandbox />);
