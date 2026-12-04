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

const DEFAULT_VIDEO_URL = '/intro.mp4';

export default function WelcomeVideo({ onEnded, onSkip }) {
  const videoRef = useRef(null);
  const endedRef = useRef(false);
  const [muted, setMuted] = useState(false);

  const videoUrl = localStorage.getItem('zord_welcome_video_url') || DEFAULT_VIDEO_URL;

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (!videoUrl) { onSkip(); return; }

    let safetyTimer;
    const start = async () => {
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
    onEnded();
  };

  const unmute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.currentTime = 0;
    v.play().catch(() => {});
    setMuted(false);
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black flex items-center justify-center">
      <video
        ref={videoRef}
        src={videoUrl}
        poster="/intro-poster.jpg"
        className="w-full h-full object-contain bg-black"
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
            🔊 تشغيل الصوت
          </button>
        )}
        <button onClick={handleEnded} className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white/80 backdrop-blur">
          تخطي
        </button>
      </div>
    </div>
  );
}
