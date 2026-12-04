import { useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

// Remembers the scroll position of every page and restores it when the user
// comes back (browser back / bottom nav). New pages open at the top.
const positions = new Map()

export default function ScrollManager() {
  const { pathname, search } = useLocation()
  const navType = useNavigationType()
  const key = pathname + search

  useEffect(() => {
    const save = () => positions.set(key, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => { save(); window.removeEventListener('scroll', save) }
  }, [key])

  useLayoutEffect(() => {
    const y = positions.get(key)
    if (navType === 'POP' && y != null) {
      // wait for content to render before restoring
      let tries = 0
      const tick = () => {
        if (document.body.scrollHeight >= y + window.innerHeight || tries > 30) window.scrollTo(0, y)
        else { tries++; requestAnimationFrame(tick) }
      }
      tick()
    } else {
      window.scrollTo(0, 0)
    }
  }, [key, navType])

  return null
}
