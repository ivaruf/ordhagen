/*
 * i18n.js — which language Ordhagen speaks, and every word it says.
 *
 * The hub's contract (CLAUDE.md §2, "Two languages, Norwegian first"):
 * bokmål and English, Norwegian by default whatever the browser prefers, one
 * choice for the whole arcade stored as `arcade.lang.v1`, switched live from
 * the menu panel. Sugarflip's js/i18n.js with Ordhagen's words.
 *
 *   t(key, ...args)     the current language, else English, else the key
 *   getLang()           "nb" | "en"
 *   setLang(lang)       validate, store, set <html lang>, repaint, then
 *                       dispatch `arcade:lang` on document
 *   paintStatic(root)   [data-i18n] -> textContent,
 *                       [data-i18n-label] -> aria-label and title,
 *                       [data-i18n-aria] -> aria-label only
 *
 * The language of the menus is not the language of a board: a board keeps
 * the words it was made with (DESIGN.md §1), and only the next new board
 * follows a switch. js/update.js and js/screen.js import nothing and keep
 * their own few words; so does the crash bar in index.html.
 */

const KEY = 'arcade.lang.v1';

function initial() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'nb' || saved === 'en') return saved;
  } catch {
    // No storage: the default stands.
  }
  return 'nb';
}

let lang = initial();
document.documentElement.lang = lang;

export const getLang = () => lang;

const STRINGS = {
  nb: {
    'start.tag': 'Finn ordene som gjemmer seg i hagebedet.',
    'size': 'Størrelse',
    'level': 'Vanskelighet',
    'level.easy': 'Lett',
    'level.medium': 'Middels',
    'level.hard': 'Vanskelig',
    'level.easy.hint': 'Ord bortover og nedover. Vanlige, korte ord.',
    'level.medium.hint': 'Også på skrå. Flere og lengre ord.',
    'level.hard.hint': 'Alle veier, også baklengs. Sjeldnere ord.',
    'play': 'Spill',
    'continue': 'Fortsett',
    'newBoard': 'Nytt brett',
    'menu': 'Meny',
    'settings': 'Innstillinger',
    'menu.tag': 'Brettet ditt blir lagret.',
    'resume': 'Fortsett',
    'mainMenu': 'Hovedmeny',
    'back': 'Tilbake',
    'music': 'Musikk',
    'sfx': 'Effekter',
    'mute': 'Lyd av',
    'unmute': 'Lyd på',
    'language': 'Språk',
    'exit.arcade': 'Tilbake til arkaden',
    'exit.close': 'Lukk',
    'exit.refused': 'Lukk vinduet selv',
    'board.label': 'Bokstavbrettet. Dra fra første til siste bokstav, eller trykk på begge.',
    'list.title': 'Ord',
    'list.count': (n, of) => `${n} av ${of}`,
    'list.tip': 'Trykk på et ord for å få et hint.',
    'list.found': (w) => `Funnet: ${w}`,
    'list.word': (w, found) => (found ? `${w}, funnet` : `${w}. Trykk for et hint`),
    'done.title': 'Hagen blomstrer!',
    'done.text': (n) => `Du fant alle ${n} ordene.`,
    'saved.other': 'Brettet er på engelsk.',
    'load.fail': 'Fant ikke ordlista. Prøv igjen.',
    'loading': 'Sår frø …',
  },
  en: {
    'start.tag': 'Find the words hiding in the garden bed.',
    'size': 'Size',
    'level': 'Difficulty',
    'level.easy': 'Easy',
    'level.medium': 'Medium',
    'level.hard': 'Hard',
    'level.easy.hint': 'Words go across and down. Short, common words.',
    'level.medium.hint': 'Diagonals too. More and longer words.',
    'level.hard.hint': 'Every way, backwards too. Rarer words.',
    'play': 'Play',
    'continue': 'Continue',
    'newBoard': 'New board',
    'menu': 'Menu',
    'settings': 'Settings',
    'menu.tag': 'Your board is saved as you go.',
    'resume': 'Resume',
    'mainMenu': 'Main menu',
    'back': 'Back',
    'music': 'Music',
    'sfx': 'Effects',
    'mute': 'Mute',
    'unmute': 'Unmute',
    'language': 'Language',
    'exit.arcade': 'Back to arcade',
    'exit.close': 'Close',
    'exit.refused': 'Close the window yourself',
    'board.label': 'The letter board. Drag from the first letter to the last, or tap both.',
    'list.title': 'Words',
    'list.count': (n, of) => `${n} of ${of}`,
    'list.tip': 'Tap a word for a hint.',
    'list.found': (w) => `Found: ${w}`,
    'list.word': (w, found) => (found ? `${w}, found` : `${w}. Tap for a hint`),
    'done.title': 'The garden is in bloom!',
    'done.text': (n) => `You found all ${n} words.`,
    'saved.other': 'This board is in Norwegian.',
    'load.fail': "Couldn't load the word list. Try again.",
    'loading': 'Sowing seeds…',
  },
};

const warned = new Set();

export function t(key, ...args) {
  let v = STRINGS[lang][key];
  if (v === undefined) v = STRINGS.en[key];
  if (v === undefined) {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(`Ordhagen: no words for "${key}"`);
    }
    return key;
  }
  return typeof v === 'function' ? v(...args) : v;
}

export function paintStatic(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-label]')) {
    const s = t(el.dataset.i18nLabel);
    el.setAttribute('aria-label', s);
    el.title = s;
  }
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const b of root.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
}

export function setLang(next) {
  if (next !== 'nb' && next !== 'en') return;
  lang = next;
  document.documentElement.lang = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Not remembered; this visit still switches.
  }
  paintStatic();
  document.dispatchEvent(new CustomEvent('arcade:lang', { detail: lang }));
}
