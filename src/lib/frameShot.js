// Saves the moment on screen as a picture. Only the video's own frame is drawn,
// at its full size: no buttons, subtitles, watermark or brightness change.

function drawFrame(video) {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  // Throws when the video's own site does not let other pages read its pixels.
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty frame'))), 'image/png');
  });
}

/**
 * A plain file link is played without asking its site for permission to read the
 * picture. Ask once here; a site that allows it gives the same frame, any other
 * one fails and the viewer is told.
 */
function drawPermittedFrame(video) {
  const url = video.currentSrc || video.src || '';
  if (!/^https?:/i.test(url) || /\.m3u8(\?|$)/i.test(url)) return Promise.reject(new Error('blocked'));
  const at = video.currentTime;
  return new Promise((resolve, reject) => {
    const copy = document.createElement('video');
    const done = (settle, value) => {
      clearTimeout(timer);
      copy.onerror = null;
      copy.removeAttribute('src');
      copy.load();
      settle(value);
    };
    const timer = setTimeout(() => done(reject, new Error('timeout')), 12000);
    copy.crossOrigin = 'anonymous';
    copy.muted = true;
    copy.preload = 'auto';
    copy.onerror = () => done(reject, new Error('blocked'));
    copy.onloadeddata = () => { copy.onloadeddata = null; copy.currentTime = at; };
    copy.onseeked = () => drawFrame(copy).then((blob) => done(resolve, blob), (error) => done(reject, error));
    copy.src = url;
  });
}

const isAppleTouch = () => /iP(hone|ad|od)/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function frameName(title, episode, seconds) {
  const work = String(title || '').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 60) || 'Zord';
  const at = Math.max(0, Math.floor(Number(seconds) || 0));
  const clock = `${Math.floor(at / 60)}m${String(at % 60).padStart(2, '0')}s`;
  return `${work}${episode ? ` - ${episode}` : ''} - ${clock}.png`;
}

/** @returns {Promise<'saved' | 'cancelled' | 'blocked' | 'notready'>} */
export async function saveFrame(video, name) {
  if (!video?.videoWidth || video.readyState < 2) return 'notready';
  let blob;
  try {
    blob = await drawFrame(video);
  } catch {
    try { blob = await drawPermittedFrame(video); } catch { return 'blocked'; }
  }
  // An iPhone keeps pictures in Photos only through its own share sheet.
  if (isAppleTouch() && navigator.canShare) {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return 'saved'; } catch (error) {
        if (error?.name === 'AbortError') return 'cancelled';
      }
    }
  }
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
  return 'saved';
}
