import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { richParts } from '@/lib/chat/rich';
import { useText } from './ui';

const HERE = 'https://lordzsx.github.io';
/** A message's text with its links, bold, struck, code and hidden parts. */
export default function Rich({ text }) {
  const parts = useMemo(() => richParts(text), [text]);
  return <Parts parts={parts} />;
}
function Parts({ parts }) {
  return parts.map((p, i) => {
    if (p.kind === 'link') return <Address key={i} href={p.text} />;
    if (p.kind === 'spoiler') return <Spoiler key={i} parts={p.parts} />;
    if (p.kind === 'bold') return <strong key={i} className="font-black"><Parts parts={p.parts} /></strong>;
    if (p.kind === 'strike') return <s key={i} className="opacity-70"><Parts parts={p.parts} /></s>;
    if (p.kind === 'code') return <code key={i} dir="ltr" className="chat-code">{p.text}</code>;
    return p.text;
  });
}
function Address({ href }) {
  const look = 'underline decoration-1 underline-offset-[3px] [overflow-wrap:anywhere]';
  if (href === HERE || href.startsWith(`${HERE}/`)) return <Link to={href.slice(HERE.length) || '/'} className={look}><bdi>{href}</bdi></Link>;
  return <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={look}><bdi>{href}</bdi></a>;
}
function Spoiler({ parts }) {
  const L = useText();
  const [open, setOpen] = useState(false);
  if (open) return <span className="chat-spoiler is-open"><Parts parts={parts} /></span>;
  return <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label={L('حرق مخفي، اضغط لإظهاره', 'Hidden spoiler, press to show it')} className="chat-spoiler"><span aria-hidden="true"><Parts parts={parts} /></span></button>;
}
