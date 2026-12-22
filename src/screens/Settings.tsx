import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, getSetting, setSetting } from '../db';
import { exportCSV, exportJSON, importJSON } from '../lib/backup';
import { convertBooksToPercent } from '../db';
import { deleteEntry } from '../lib/actions';
import { yearOf } from '../lib/stats';
import { useLibrary } from '../hooks';
import { Icon, toast } from '../components/ui';
import type { Nav } from '../App';

export function Settings({ nav }: { nav: Nav }) {
  const [tmdb, setTmdb] = useState('');
  const [rawg, setRawg] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [confirmImport, setConfirmImport] = useState<File | null>(null);
  const last = useLiveQuery(() => db.settings.get('lastBackup'));
  const reminder = useLiveQuery(() => db.settings.get('backupReminder'));
  const remindOn = reminder?.value !== 'off';
  const stored = useLiveQuery(async () => {
    const es = await db.entries.toArray();
    const by = (st: string) => es.filter((e) => e.status === st).length;
    return { total: es.length, done: by('done'), active: by('active'), want: by('want'), dropped: by('dropped') };
  });
  const [checking, setChecking] = useState(false);
  const lib = useLibrary();
  const year = new Date().getFullYear();
  // Everything that isn't on the Year screen (in progress) or this year's Finished shelf, with the reason.
  const hidden = (lib?.entries ?? [])
    .map((e) => {
      const item = lib!.items.get(e.itemId);
      let why = '';
      if (!item) why = 'Its title and details are missing';
      else if (e.status === 'want') why = 'Saved as "Want" (Log → Up next)';
      else if (e.status === 'dropped') why = 'Marked as dropped (Log → Dropped, at the bottom)';
      else if (e.status === 'done' && (e.finishedOn ?? '') > new Date().toISOString().slice(0, 10)) why = `Finish date is in the future (${e.finishedOn}). Open it and fix the date.`;
      else if (e.status === 'done' && yearOf(e.finishedOn) !== year) why = `Finished date is ${e.finishedOn || 'missing'}`;
      else if (e.status !== 'done' && e.status !== 'active') why = `Unknown status "${e.status}"`;
      return { e, item, why };
    })
    .filter((x) => x.why);
  const [confirmDel, setConfirmDel] = useState<{ id: number; at: number } | null>(null);
  const checkUpdate = async () => {
    setChecking(true);
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
      if (reg?.installing || reg?.waiting) {
        toast('Updating…');
        setTimeout(() => location.reload(), 1500);
      } else toast("You're on the latest version");
    } catch {
      toast("Couldn't check (offline?)");
    } finally {
      setChecking(false);
    }
  };
  useEffect(() => {
    getSetting('tmdbKey').then((v) => setTmdb(v ?? ''));
    getSetting('rawgKey').then((v) => setRawg(v ?? ''));
    navigator.storage?.persisted?.().then(setPersisted);
  }, []);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;

  return (
    <div className="full paper">
      <div className="screen">
        <div className="row">
          <button onClick={nav.close} aria-label="Back" style={{ border: 0, background: 'none', padding: 4 }}><Icon name="back" /></button>
          <h1 className="h2" style={{ fontSize: 28 }}>Settings</h1>
        </div>

        {!standalone && (
          <div className="card" style={{ marginTop: 16, fontSize: 14, lineHeight: 1.45 }}>
            <b>Install it:</b> in Safari tap the Share button, then <b>Add to Home Screen</b>. It then opens full-screen, works offline, and iPhone keeps its data safe from cleanup.
          </div>
        )}

        <h2 className="h2" style={{ marginTop: 22 }}>Backup</h2>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
          Everything lives only on this phone. Save a backup file to Files or iCloud Drive now and then. {last ? `Last backup: ${new Date(last.value).toLocaleDateString()}.` : 'No backup yet.'}
          {persisted === false && ' Storage is not yet marked as persistent; installing to the Home Screen fixes that.'}
        </p>
        <div className="stack">
          <button className="btn solid block" onClick={() => exportJSON().then(() => toast('Backup saved')).catch(() => {})}>Save backup file</button>
          <button className="between card" style={{ border: 0, width: '100%', textAlign: 'left' }} role="switch" aria-checked={remindOn} onClick={() => setSetting('backupReminder', remindOn ? 'off' : 'on')}>
            <span className="stack" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>Weekly reminder</span>
              <span className="muted" style={{ fontSize: 12 }}>A dismissable note on the Year screen when it's been a week</span>
            </span>
            <span style={{ width: 46, height: 28, borderRadius: 999, background: remindOn ? 'var(--ink)' : 'var(--line)', position: 'relative', flexShrink: 0 }}>
              <span style={{ position: 'absolute', top: 3, left: remindOn ? 21 : 3, width: 22, height: 22, borderRadius: 999, background: '#fff', transition: 'left .2s' }} />
            </span>
          </button>
          <label className="btn block" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            Restore from backup…
            <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && setConfirmImport(e.target.files[0])} />
          </label>
          {confirmImport && (
            <div className="card stack">
              <span style={{ fontSize: 14 }}>This replaces everything in the app with <b>{confirmImport.name}</b>.</span>
              <div className="row">
                <button className="btn small solid" onClick={() => importJSON(confirmImport).then(async (r) => { await convertBooksToPercent(); toast(`Restored ${r.entries} entries`); setConfirmImport(null); }).catch((err) => toast(err.message))}>Replace my data</button>
                <button className="btn small" style={{ border: 0 }} onClick={() => setConfirmImport(null)}>Cancel</button>
              </div>
            </div>
          )}
          <button className="btn block" style={{ border: 0 }} onClick={() => exportCSV().catch(() => {})}>Export spreadsheet (CSV)</button>
        </div>

        <h2 className="h2" style={{ marginTop: 22 }}>Search keys</h2>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
          Book and comic search works out of the box. Movies and TV need a free TMDB key (themoviedb.org → Settings → API). Games need a free RAWG key (rawg.io/apidocs). Keys stay on this phone.
        </p>
        <div className="stack" style={{ gap: 12 }}>
          <label className="field">TMDB API key (v3)<input className="input" value={tmdb} onChange={(e) => setTmdb(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
          <label className="field">RAWG API key<input className="input" value={rawg} onChange={(e) => setRawg(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
          <button className="btn block" onClick={async () => { await setSetting('tmdbKey', tmdb.trim()); await setSetting('rawgKey', rawg.trim()); toast('Keys saved'); }}>Save keys</button>
        </div>
        <h2 className="h2" style={{ marginTop: 22 }}>About</h2>
        <div className="card stack" style={{ gap: 6, fontSize: 14 }}>
          <div className="between"><span>Version</span><b>{__BUILD__}</b></div>
          {stored && (
            <div className="between"><span>Stored on this phone</span><b>{stored.total} items</b></div>
          )}
          {stored && (
            <span className="muted" style={{ fontSize: 12 }}>
              {stored.done} finished · {stored.active} in progress · {stored.want} want · {stored.dropped} dropped
            </span>
          )}
          <button className="btn small" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={checkUpdate} disabled={checking}>Check for update</button>
        </div>
        {hidden.length > 0 && (
          <>
            <h2 className="h2" style={{ marginTop: 22 }}>Not shown on your main screens</h2>
            <p className="muted" style={{ fontSize: 13 }}>These are saved but aren't on your Year screen or this year's Finished shelf. Open one to fix its dates or status, or delete duplicates.</p>
            <div className="stack">
              {hidden.map(({ e, item, why }) => (
                <div key={e.id} className="card stack" style={{ gap: 6 }}>
                  <div className="between">
                    <b style={{ fontSize: 15 }}>{item?.title ?? `Untitled entry #${e.id}`}</b>
                    <span className="muted" style={{ fontSize: 11 }}>#{e.id}</span>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--danger)' }}>{why}</span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {[item?.type, e.status, e.startedOn && `started ${e.startedOn}`, e.finishedOn && `finished ${e.finishedOn}`, `added ${e.createdAt?.slice(0, 16).replace('T', ' ')}`].filter(Boolean).join(' · ')}
                  </span>
                  <div className="row">
                    {item && <button className="btn small solid" onClick={() => nav.entry(e.id!)}>Open</button>}
                    {confirmDel?.id === e.id ? (
                      <button className="btn small" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }} onClick={() => Date.now() - (confirmDel?.at ?? 0) > 700 && deleteEntry(e.id!).then(() => toast('Deleted'))}>Really delete?</button>
                    ) : (
                      <button className="btn small" style={{ border: 0 }} onClick={() => setConfirmDel({ id: e.id!, at: Date.now() })}>Delete</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <details style={{ marginTop: 12 }}>
          <summary className="muted" style={{ fontSize: 13 }}>Diagnostics (for bug reports)</summary>
          <pre style={{ fontSize: 10, whiteSpace: 'pre-wrap', userSelect: 'text', WebkitUserSelect: 'text', background: 'var(--card)', padding: 10, borderRadius: 10 }}>
            {navigator.userAgent + '\n' + hidden.map((h) => `hidden #${h.e.id} item=${h.e.itemId}${h.item ? '' : '(missing)'} ${h.e.status} s=${h.e.startedOn} f=${h.e.finishedOn}`).join('\n') + '\n' + (JSON.parse(localStorage.getItem('diag') ?? '[]') as string[]).join('\n')}
          </pre>
        </details>

        <p className="muted" style={{ fontSize: 11, marginTop: 24 }}>Book and comic data from Open Library. Movie and TV data from TMDB (this product uses the TMDB API but is not endorsed or certified by TMDB). Game data from RAWG.</p>
      </div>
    </div>
  );
}
