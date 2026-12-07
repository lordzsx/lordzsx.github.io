import { useRef, useEffect, useState } from 'react';

/**
 * WelcomeVideo — full-screen opening video with sound (the My Zord logo intro).
 *
 * Shown on first install and on first login with a new account
 * (gate handled in App.jsx via a per-account localStorage flag).
 *
 *  - plays with sound when the browser allows it
 *  - if the browser blocks sound before a tap, it plays muted and shows a
 *    "تشغيل الصوت" button instead of skipping the video
 *  - "تخطي" closes it; it is marked watched once it ends
 */

// Tall screens (phones) get the vertical 1080x1920 version so the intro fills
// the whole screen; wide screens get the square version.
const isTall = () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth * 1.15;
const VIDEO = () => isTall()
  ? { src: '/my-zord-intro-v.mp4', poster: '/my-zord-intro-v-poster.jpg', fit: 'object-cover' }
  : { src: '/my-zord-intro.mp4', poster: '/my-zord-intro-poster.jpg', fit: 'object-contain' };

export default function WelcomeVideo({ onEnded, onSkip }) {
  const videoRef = useRef(null);
  const endedRef = useRef(false);
  const [muted, setMuted] = useState(false);

  const [video] = useState(VIDEO);
  const videoUrl = video.src;

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (!videoUrl) { onSkip(); return; }

    let safetyTimer;
    // Full screen on its own when the browser allows it (installed app, or a
    // recent tap); otherwise the black layer already covers the whole screen.
    const goFull = () => {
      try {
        const el = document.documentElement;
        if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      } catch { /* not allowed — fine */ }
    };
    const start = async () => {
      goFull();
      try {
        v.muted = false;
        await v.play();
      } catch {
        try {
          v.muted = true;
          setMuted(true);
          await v.play();
        } catch {
          if (!endedRef.current) onSkip();
          return;
        }
      }
      safetyTimer = setTimeout(() => { if (!endedRef.current) onSkip(); }, 30000);
    };
    start();
    return () => { if (safetyTimer) clearTimeout(safetyTimer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnded = () => {
    endedRef.current = true;
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch { /* ignore */ }
    onEnded();
  };

  const unmute = () => {
    try { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); } catch { /* ignore */ }
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.currentTime = 0;
    v.play().catch(() => {});
    setMuted(false);
  };

  return (
    <div className="fixed inset-0 z-[300] bg-black overflow-hidden" style={{ width: '100vw', height: '100dvh' }}>
      <video
        ref={videoRef}
        src={videoUrl}
        poster={video.poster}
        className={`absolute inset-0 w-full h-full ${video.fit} bg-black`}
        playsInline
        autoPlay
        controls={false}
        disablePictureInPicture
        disableRemotePlayback
        onEnded={handleEnded}
        onError={() => { if (!endedRef.current) onSkip(); }}
        style={{ pointerEvents: 'none' }}
      />
      <div className="absolute inset-x-0 bottom-10 flex justify-center gap-3" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {muted && (
          <button onClick={unmute} className="rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white backdrop-blur">
            تشغيل الصوت
          </button>
        )}
        <button onClick={handleEnded} className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white/80 backdrop-blur">
          تخطي
        </button>
      </div>
    </div>
  );
}
