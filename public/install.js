// "Install the app" on phones and tablets. Android browsers that can do it ask by themselves (beforeinstallprompt);
// on iPhone and iPad, and elsewhere, only the person can add the page to the home screen: we show how.
const UA = navigator.userAgent, iOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1); // iPads say they are Macs
const mobile = iOS || /Android/.test(UA), inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|; wv\)/.test(UA); // pages opened inside another app cannot be installed
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let asking = null; // the browser's own question, kept until the button is pressed
if (mobile) addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); asking = e; });

export function installButton(button, { t, el, head, openDialog, closeDialog, toast }) {
  const show = () => { button.hidden = !mobile || !!window.__TAURI__ || installed(); };
  show();
  addEventListener('appinstalled', () => { asking = null; button.hidden = true; closeDialog(); toast(t('ins.done')); });
  matchMedia('(display-mode: standalone)').addEventListener?.('change', show);
  button.onclick = async () => {
    if (asking) { const e = asking; asking = null; try { await e.prompt(); return; } catch {} } // it can be asked only once: next time, the steps
    const steps = inApp ? null : ['1', '2', '3'].map((n) => el('li', {}, t((iOS ? 'ins.ios' : 'ins.android') + n)));
    openDialog('install', [head(t('ins.title')), el('p', {}, t('ins.why')), steps ? el('ol.steplist', {}, steps) : el('p', {}, el('b', {}, t(iOS ? 'ins.inAppIos' : 'ins.inApp'))), iOS && el('p.note', {}, t('ins.iosNote'))]);
  };
}
