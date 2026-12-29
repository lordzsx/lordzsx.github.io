/** AniSkip opening/ending ranges, and whether a scene follows the ending. */
export function parseSkipTimes(data) {
  const pick = (type) => {
    const i = data?.results?.find((r) => r.skipType === type)?.interval;
    return i && i.endTime > i.startTime ? { start: i.startTime, end: i.endTime } : null;
  };
  return { op: pick('op'), ed: pick('ed') };
}

// A short tail after the ending is usually a title card, not a scene.
export const hasBonusScene = (ed, duration) => Boolean(ed) && duration > 0 && duration - ed.end > 20;
