// UI strings: English first, Italian as a translation. Static markup uses data-i18n* attributes;
// scripts call t('key', { vars }). English unless the player
// chose Italian (the button, or ?lang=it).

const STRINGS = {
  it: {
    "level.1": "Principiante",
    "level.2": "Facile",
    "level.3": "Medio",
    "level.4": "Esperto",
    "level.5": "Maestro",
    "style.balanced": "Equilibrato",
    "style.aggressive": "Aggressivo",
    "style.cautious": "Prudente",
    "ui.rules": "Regole",
    "ui.lang": "Lingua",
    "chat.title": "Chat",
    "chat.send": "Invia",
    "chat.placeholder": "Scrivi un messaggio…",
    "chat.emoji": "Emoticon",
    "chat.reactions": "Reazioni",
    "chat.me": "Tu",
    "chat.them": "Avversario",
    "chat.wait": "attendi {s}s",
    "chat.tooManyEmoji": "Massimo {n} emoticon per messaggio",
    "react.clap": "Applausi",
    "react.fire": "Fuoco",
    "react.wow": "Wow",
    "react.laugh": "Risata",
    "react.gg": "Bella partita",
    "react.boom": "Boom",
  },
  en: {
    "level.1": "Beginner",
    "level.2": "Easy",
    "level.3": "Medium",
    "level.4": "Expert",
    "level.5": "Master",
    "style.balanced": "Balanced",
    "style.aggressive": "Aggressive",
    "style.cautious": "Cautious",
    "ui.rules": "Rules",
    "ui.lang": "Language",
    "chat.title": "Chat",
    "chat.send": "Send",
    "chat.placeholder": "Write a message…",
    "chat.emoji": "Emoji",
    "chat.reactions": "Reactions",
    "chat.me": "You",
    "chat.them": "Opponent",
    "chat.wait": "wait {s}s",
    "chat.tooManyEmoji": "At most {n} emoji per message",
    "react.clap": "Applause",
    "react.fire": "Fire",
    "react.wow": "Wow",
    "react.laugh": "Laugh",
    "react.gg": "Good game",
    "react.boom": "Boom",
  },
};

// text.js adds the strings of the game itself.
export function addStrings(more) { for (const l of LANGS) Object.assign(STRINGS[l], more[l]); }

export const LANGS = ['en', 'it'];
const KEY = 'borderdice.lang';
const listeners = [];

function detect() {
  try { const saved = localStorage.getItem(KEY); if (LANGS.includes(saved)) return saved; } catch {}
  const q = new URLSearchParams(location.search).get('lang');
  if (LANGS.includes(q)) return q;
  return 'en';
}

let lang = detect();
export const getLang = () => lang;

export function t(key, vars = {}) {
  const s = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

// Fill every element marked with data-i18n (text), data-i18n-title, data-i18n-placeholder, data-i18n-aria.
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
}

export function setLang(next) {
  if (!LANGS.includes(next) || next === lang) return;
  lang = next;
  try { localStorage.setItem(KEY, lang); } catch {}
  applyStatic();
  for (const f of listeners) { try { f(lang); } catch (e) { console.error(e); } }
}

export const onLangChange = (f) => listeners.push(f);
