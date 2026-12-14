import '@testing-library/jest-dom';
import { definirLangue } from '../i18n';

// Les tests vérifient les textes d'origine, en français (jsdom annonce en-US).
definirLangue('fr');
