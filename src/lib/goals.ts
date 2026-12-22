import { db } from '../db';
import { MEDIA_TYPES, TYPE_META, type Goal, type GoalMetric, type MediaType } from '../types';
import { goalValue, type Library } from './stats';

type GoalKind = Pick<Goal, 'metric' | 'mediaType'>;

export const sameKind = (a: GoalKind, b: GoalKind) => a.metric === b.metric && a.mediaType === b.mediaType;

/** How much one tap of − or + changes a target. */
export const GOAL_STEP: Record<GoalMetric, number> = { count: 1, pages: 500, episodes: 10, hours: 10, months: 0 };

export function goalTitle(metric: GoalMetric, type: MediaType | 'all', target: number) {
  const one = target === 1;
  const num = target.toLocaleString();
  switch (metric) {
    case 'months':
      return `Finish ${type === 'all' ? 'something' : type === 'tv' ? 'a TV season' : `a ${TYPE_META[type].label.toLowerCase()}`} every month`;
    case 'pages':
      return `Read ${num} ${type === 'comic' ? 'comic ' : ''}${one ? 'page' : 'pages'}`;
    case 'episodes':
      return `Watch ${num} ${one ? 'episode' : 'episodes'}`;
    case 'hours':
      return `Play ${num} ${one ? 'hour' : 'hours'}`;
    case 'count': {
      if (type === 'all') return `Finish ${num} ${one ? 'thing' : 'things'}`;
      if (type === 'tv') return `Finish ${num} ${one ? 'TV season' : 'TV seasons'}`;
      return `Finish ${num} ${TYPE_META[type][one ? 'label' : 'plural'].toLowerCase()}`;
    }
  }
}

export interface GoalIdea extends GoalKind {
  target: number;
  /** What actually happened in the year being reviewed. */
  actual: number;
}

/**
 * Goals to offer for the year after `year`: that year's goals first, then a finish count for each
 * media type without one. One that was beaten is offered at the level actually reached.
 */
export function goalIdeas(lib: Library, year: number): GoalIdea[] {
  const ideas: GoalIdea[] = [];
  const add = (metric: GoalMetric, mediaType: MediaType | 'all', oldTarget: number) => {
    if (ideas.some((i) => sameKind(i, { metric, mediaType }))) return;
    const actual = Math.round(goalValue(lib, { year, metric, mediaType, target: oldTarget, title: '' }));
    const step = GOAL_STEP[metric];
    const target = metric === 'months' ? 12 : Math.max(oldTarget, Math.ceil(actual / step) * step);
    if (target > 0) ideas.push({ metric, mediaType, target, actual });
  };
  for (const g of lib.goals) if (g.year === year) add(g.metric, g.mediaType, g.target);
  for (const t of MEDIA_TYPES) add('count', t, 0);
  if (!ideas.length) {
    add('count', 'book', 12);
    add('count', 'movie', 12);
  }
  return ideas;
}

/** Add a goal unless the year already has one of the same kind (guards against double taps). */
export async function addGoal(year: number, { metric, mediaType, target }: GoalKind & { target: number }) {
  await db.transaction('rw', db.goals, async () => {
    const existing = await db.goals.where('year').equals(year).toArray();
    if (existing.some((g) => sameKind(g, { metric, mediaType }))) return;
    await db.goals.add({ year, metric, mediaType, target, title: goalTitle(metric, mediaType, target) });
  });
}

/** Move a goal's target one step up or down, landing on whole steps and never reaching zero. */
export async function stepGoal(id: number, dir: 1 | -1) {
  await db.goals.where(':id').equals(id).modify((g) => {
    const step = GOAL_STEP[g.metric];
    if (!step) return;
    const next = dir > 0 ? (Math.floor(g.target / step) + 1) * step : (Math.ceil(g.target / step) - 1) * step;
    if (next <= 0) return;
    g.target = next;
    g.title = goalTitle(g.metric, g.mediaType, next);
  });
}
