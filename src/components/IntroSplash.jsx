import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'

// Opening video with sound. Browsers only allow sound after a tap, so the
// video starts with sound when allowed, otherwise muted with a sound button.
// Shown once per app launch (session); can be turned off in Settings.

export function shouldShowIntro() {
  try {
    if (localStorage.getItem('zord_intro_off') === '1') return false
    return sessionStorage.getItem('zord_intro_seen') !== '1'
  } catch { return false }
}

export default function IntroSplash({ onDone }) {
  const ref = useRef(null)
  const [muted, setMuted] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const finish = () => {
    try { sessionStorage.setItem('zord_intro_seen', '1') } catch { /* ignore */ }
    setLeaving(true)
    setTimeout(onDone, 350)
  }

  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = false
    v.play().catch(() => {
      v.muted = true
      setMuted(true)
      v.play().catch(finish)
    })
    const t = setTimeout(finish, 9000) // safety net
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const unmute = (e) => {
    e.stopPropagation()
    const v = ref.current
    v.muted = false
    v.currentTime = 0
    v.play()
    setMuted(false)
  }

  return (
    <div className={`fixed inset-0 z-[100] flex items-center justify-center bg-black transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}>
      <video
        ref={ref}
        src="/intro.mp4"
        poster="/intro-poster.jpg"
        playsInline
        preload="auto"
        onEnded={finish}
        className="h-full max-h-[100vh] w-full max-w-[100vw] object-contain"
      />
      <div className="absolute inset-x-0 bottom-10 flex items-center justify-center gap-3" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {muted && (
          <button onClick={unmute} className="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white backdrop-blur">
            <Volume2 size={16} /> تشغيل الصوت
          </button>
        )}
        <button onClick={finish} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white/80 backdrop-blur">
          {muted ? <VolumeX size={16} /> : null} تخطي
        </button>
      </div>
    </div>
  )
}
