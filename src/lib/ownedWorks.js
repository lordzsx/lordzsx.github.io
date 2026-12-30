import { getSection } from './storage';

const plain = (id) => String(id ?? '').replace(/^mal[:_]/, '');

/** A test for "is this catalogue work already in my library?". */
export function ownedTest(section) {
  const owned = new Set(getSection(section).map((it) => plain(it.malId ?? it.mal_id ?? it.workId)));
  return (work) => owned.has(plain(work.workId || work.mal_id));
}
