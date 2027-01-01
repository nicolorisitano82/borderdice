// The desktop app only: is there a newer release on GitHub? Asked at most once a day, and each version is
// announced once. Nothing is installed by itself: the file goes to Downloads, is checked against its SHA-256,
// then it is opened and the app closes. The rest is done by hand, as the first time.
const FEED = 'https://api.github.com/repos/nicolorisitano82/borderdice/releases/latest', DAY = 864e5;
const KEY = 'borderdice.update'; // { off, at, said, found }

// 1.12.0 is newer than 1.9.3; a missing part is a zero
export function newer(a, b) {
  const [x, y] = [a, b].map((v) => String(v).replace(/^v/, '').split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
// what a release offers to this computer, or null: also while its files are still being added
export function offerOf(release, running, windows) {
  const version = /^v(\d+\.\d+\.\d+)$/.exec(release?.tag_name || '')?.[1], name = windows ? 'Borderdice-windows-setup.exe' : 'Borderdice-mac.dmg';
  const file = (n) => Array.isArray(release?.assets) && release.assets.find((a) => a?.name === n && a.state !== 'starter');
  if (!version || release.draft || release.prerelease || !newer(version, running) || !file(name) || !file(`${name}.sha256`)) return null;
  return { version, mb: Math.max(0.1, (file(name).size || 0) / 1e6).toFixed(1) };
}

export function startUpdates({ version, t, el, head, openDialog, closeDialog, toast, store, atHome, button }) {
  const windows = /Windows/.test(navigator.userAgent), { invoke } = window.__TAURI__.core;
  const mem = () => store.get(KEY) || {}, keep = (x) => store.set(KEY, { ...mem(), ...x });
  let found = mem().found, busy = false; // remembered until this copy is replaced
  if (!found || !/^\d+\.\d+\.\d+$/.test(found.version) || !newer(found.version, version)) found = null;
  const label = () => { button.hidden = false; button.textContent = found ? t('up.out', { v: found.version }) : t('up.check'); button.classList.toggle('news', !!found); };
  const btn = (key, onclick, cls = '') => el(`button${cls}`, { type: 'button', onclick }, t(key));

  async function check(loud) {
    if (busy) return;
    busy = true;
    try {
      const r = await fetch(FEED, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      found = offerOf(await r.json(), version, windows); keep({ at: Date.now(), found }); label();
    } catch (e) { console.warn(e); if (loud) toast(t('up.noAnswer')); return; } finally { busy = false; }
    if (loud) return found ? offer() : none();
    if (found && mem().said !== found.version && atHome()) { keep({ said: found.version }); offer(); }
  }
  const daily = () => el('label.check', {}, el('input', { type: 'checkbox', checked: !mem().off, onchange: (e) => keep({ off: !e.target.checked }) }), ' ', t('up.daily'));
  const none = () => openDialog('update', [head(t('up.title')), el('p', {}, t('up.none', { v: version })), daily()]);
  const offer = () => openDialog('update', [head(t('up.out', { v: found.version })), el('p', {}, t(windows ? 'up.how.win' : 'up.how.mac', { v: version, n: found.mb })), daily(),
    el('div.row', {}, btn('up.get', download, '.primary'), btn('up.later', closeDialog), el('a', { href: `https://github.com/nicolorisitano82/borderdice/releases/tag/v${found.version}`, target: '_blank' }, t('up.notes')))]);
  async function download() {
    if (busy) return;
    busy = true;
    const bar = el('progress', { max: 1, value: 0 }), step = (e) => { bar.value = e.detail; };
    addEventListener('update-progress', step);
    openDialog('update', [el('h2', {}, t('up.getting', { v: found.version })), bar], { modal: true });
    try {
      const file = await invoke('update_download', { version: found.version });
      openDialog('update', [head(t('up.ready', { v: found.version })), el('p', {}, t(windows ? 'up.ready.win' : 'up.ready.mac', { f: file })), el('div.row', {}, btn('up.open', () => invoke('update_open').catch(() => toast(t('up.fail'))), '.primary'), btn('up.later', closeDialog))]);
    } catch (e) { console.warn(e); openDialog('update', [head(t('up.title')), el('p', {}, t(e === 'checksum' ? 'up.broken' : 'up.fail'))]); } finally { busy = false; removeEventListener('update-progress', step); }
  }
  button.onclick = () => (found ? offer() : check(true));
  label();
  const due = () => { if (!mem().off && Date.now() - (mem().at || 0) > DAY) check(false); };
  setTimeout(due, 2500); setInterval(due, 36e5);
  return label; // after a change of language
}
