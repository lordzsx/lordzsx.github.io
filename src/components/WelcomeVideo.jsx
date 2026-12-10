import { useRef, useEffect, useState } from 'react';

/**
 * WelcomeVideo — full-screen opening video with sound (the My Zord logo intro).
 *
 * Shown only the very first time the app is opened on a device (the gate is
 * in App.jsx). Settings can replay it on demand.
 *
 *  - plays with sound when the browser allows it; if the browser blocks sound
 *    before the first tap, it plays muted instead of not playing at all
 *  - no buttons on top of it (no skip, no sound toggle): it simply plays
 *    to the end and closes by itself
 *  - closes on its own if the file fails to load, or after 30 s at most
 */

// Tall screens (phones) get the vertical 1080x1920 version so the intro fills
// the whole screen; wide screens get the square version.
const isTall = () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth * 1.15;
const VIDEO = () => isTall()
  ? { src: '/my-zord-intro-v.mp4', poster: '/my-zord-intro-v-poster.jpg', fit: 'object-cover' }
  : { src: '/my-zord-intro.mp4', poster: '/my-zord-intro-poster.jpg', fit: 'object-contain' };

export default function WelcomeVideo({ onEnded }) {
  const videoRef = useRef(null);
  const endedRef = useRef(false);
  const [video] = useState(VIDEO);

  const finish = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch { /* ignore */ }
    onEnded();
  };

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    let safetyTimer;
    // Full screen on its own when the browser allows it (installed app, or a
    // recent tap); otherwise the black layer already covers the whole screen.
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    } catch { /* not allowed — fine */ }
    (async () => {
      try {
        v.muted = false;
        await v.play();
      } catch {
        try {
          v.muted = true;
          await v.play();
        } catch {
          finish();
          return;
        }
      }
      safetyTimer = setTimeout(finish, 30000);
    })();
    return () => { if (safetyTimer) clearTimeout(safetyTimer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-[300] bg-black overflow-hidden" style={{ width: '100vw', height: '100dvh' }}>
      <video
        ref={videoRef}
        src={video.src}
        poster={video.poster}
        className={`absolute inset-0 w-full h-full ${video.fit} bg-black`}
        playsInline
        autoPlay
        controls={false}
        disablePictureInPicture
        disableRemotePlayback
        onEnded={finish}
        onError={finish}
        style={{ pointerEvents: 'none' }}
      />
    </div>
  );
}
