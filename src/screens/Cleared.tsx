import { BadgeArt } from '../components/BadgeArt';
import { Cover } from '../components/ui';
import { db } from '../db';
import { badgeName, earnedBadges, nameOf, openQuests, SLOT_LABEL } from '../lib/quests';
import { join, type Library } from '../lib/stats';

/** Shown once for each quest cleared: the badge, what earned it, and the quest dealt in its place. */
export function Cleared({ id, lib, onClose }: { id: number; lib: Library; onClose: () => void }) {
  const quest = lib.quests.find((q) => q.id === id);
  if (!quest) return null;
  const by = join(lib).find((e) => e.id === quest.earnedBy);
  const dealt = openQuests(lib).find((q) => q.quest.slot === quest.slot);
  const number = [...earnedBadges(lib)].reverse().findIndex((q) => q.id === id) + 1;
  const keep = async () => {
    await db.quests.update(id, { seen: 1 });
    onClose();
  };
  return (
    <div className="full dark" role="dialog" aria-label="Quest cleared" style={{ alignItems: 'center', padding: 'calc(var(--safe-top) + 40px) 20px calc(var(--safe-bottom) + 24px)' }}>
      <p className="eyebrow" style={{ color: 'var(--blockmuted)', margin: 0 }}>Quest cleared</p>
      <div style={{ marginTop: 20, transform: 'rotate(-5deg)', animation: 'stamp .5s cubic-bezier(.2,.9,.3,1.2) both' }}><BadgeArt kind={quest.kind} size={184} /></div>
      <h1 className="display offset" style={{ fontSize: 32, lineHeight: 1, marginTop: 20, textAlign: 'center' }}>{badgeName(quest.kind)}</h1>
      <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.4, color: 'var(--blockmuted)', textAlign: 'center', maxWidth: 300 }}>{quest.earned}</p>
      <div className="stack" style={{ width: '100%', maxWidth: 360, margin: '24px 0', gap: 8 }}>
        <div className="row" style={{ gap: 12, padding: '12px 14px', borderRadius: 16, background: 'var(--dark2)' }}>
          {by && <Cover item={by.item} w={44} h={62} />}
          <div className="stack" style={{ gap: 2 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>{by ? `Earned with ${nameOf(by)}` : 'Earned'}</span>
            <span style={{ fontSize: 13, color: 'var(--blockmuted)' }}>
              {new Date(quest.clearedOn + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
              {by?.rating ? ` · ★ ${by.rating}` : ''} · Badge {number}
            </span>
          </div>
        </div>
        {dealt && (
          <>
            <span className="eyebrow" style={{ color: 'var(--blockmuted)', marginTop: 12 }}>Dealt in its place</span>
            <div className="row" style={{ gap: 12, padding: '12px 14px', borderRadius: 16, border: '2px solid var(--blockline)' }}>
              <BadgeArt kind={dealt.quest.kind} size={52} />
              <div className="stack" style={{ gap: 2 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--blockmuted)' }}>{SLOT_LABEL[dealt.quest.slot!]}</span>
                <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2 }}>{dealt.text.title}</span>
                <span style={{ fontSize: 13, color: 'var(--blockmuted)' }}>{dealt.text.note}</span>
              </div>
            </div>
          </>
        )}
      </div>
      <button className="btn block" style={{ marginTop: 'auto', flexShrink: 0, maxWidth: 360, background: 'var(--bg)', color: 'var(--ink)', border: 0 }} onClick={keep}>Keep it</button>
    </div>
  );
}
