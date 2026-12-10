import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, getSetting, setSetting } from '../db';
import { exportCSV, exportJSON, importJSON } from '../lib/backup';
import { Icon, toast } from '../components/ui';
import type { Nav } from '../App';

export function Settings({ nav }: { nav: Nav }) {
  const [tmdb, setTmdb] = useState('');
  const [rawg, setRawg] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [confirmImport, setConfirmImport] = useState<File | null>(null);
  const last = useLiveQuery(() => db.settings.get('lastBackup'));
  useEffect(() => {
    getSetting('tmdbKey').then((v) => setTmdb(v ?? ''));
    getSetting('rawgKey').then((v) => setRawg(v ?? ''));
    navigator.storage?.persisted?.().then(setPersisted);
  }, []);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;

  return (
    <div className="full" style={{ background: 'var(--bg)' }}>
      <div className="screen">
        <div className="row">
          <button onClick={nav.close} aria-label="Back" style={{ border: 0, background: 'none', padding: 4 }}><Icon name="back" /></button>
          <h1 className="h2" style={{ fontSize: 34 }}>Settings</h1>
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
          <label className="btn block" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            Restore from backup…
            <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && setConfirmImport(e.target.files[0])} />
          </label>
          {confirmImport && (
            <div className="card stack">
              <span style={{ fontSize: 14 }}>This replaces everything in the app with <b>{confirmImport.name}</b>.</span>
              <div className="row">
                <button className="btn small solid" onClick={() => importJSON(confirmImport).then((r) => { toast(`Restored ${r.entries} entries`); setConfirmImport(null); }).catch((err) => toast(err.message))}>Replace my data</button>
                <button className="btn small" style={{ border: 0 }} onClick={() => setConfirmImport(null)}>Cancel</button>
              </div>
            </div>
          )}
          <button className="btn block" style={{ border: 0 }} onClick={() => exportCSV().catch(() => {})}>Export spreadsheet (CSV)</button>
        </div>

        <h2 className="h2" style={{ marginTop: 22 }}>Search keys</h2>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
          Books search works out of the box. Movies and TV need a free TMDB key (themoviedb.org → Settings → API). Games need a free RAWG key (rawg.io/apidocs). Keys stay on this phone.
        </p>
        <div className="stack" style={{ gap: 12 }}>
          <label className="field">TMDB API key (v3)<input className="input" value={tmdb} onChange={(e) => setTmdb(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
          <label className="field">RAWG API key<input className="input" value={rawg} onChange={(e) => setRawg(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
          <button className="btn block" onClick={async () => { await setSetting('tmdbKey', tmdb.trim()); await setSetting('rawgKey', rawg.trim()); toast('Keys saved'); }}>Save keys</button>
        </div>
        <p className="muted" style={{ fontSize: 11, marginTop: 24 }}>Book data from Open Library. Movie and TV data from TMDB (this product uses the TMDB API but is not endorsed or certified by TMDB). Game data from RAWG.</p>
      </div>
    </div>
  );
}
