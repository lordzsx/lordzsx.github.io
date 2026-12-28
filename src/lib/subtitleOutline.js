// Shared black outline for video subtitles (custom overlays and native ::cue).
// A 12-direction 2px ring keeps letterforms (especially Arabic) intact — unlike
// a thick -webkit-text-stroke — with a soft drop shadow for separation.
export const SUB_OUTLINE_SHADOW = [
  '2px 0 0 #000',
  '-2px 0 0 #000',
  '0 2px 0 #000',
  '0 -2px 0 #000',
  '1.73px 1px 0 #000',
  '-1.73px 1px 0 #000',
  '1.73px -1px 0 #000',
  '-1.73px -1px 0 #000',
  '1px 1.73px 0 #000',
  '-1px 1.73px 0 #000',
  '1px -1.73px 0 #000',
  '-1px -1.73px 0 #000',
  '0 2px 6px rgba(0,0,0,0.85)',
].join(', ');
