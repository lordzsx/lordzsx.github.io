import { useCallback, useEffect, useState } from 'react'
import { gql, CARD_FIELDS } from './anilist'
import { useStore } from './store'

// In-app notifications are built from the user's subscriptions: every episode
// of a subscribed anime that aired in the last 14 days becomes one entry.
// Dismissed entries are remembered per user on this device.

const Q = `
query ($ids: [Int], $from: Int, $to: Int) {
  Page(perPage: 50) {
    airingSchedules(mediaId_in: $ids, airingAt_greater: $from, airingAt_lesser: $to, sort: [TIME_DESC]) {
      id episode airingAt media { ${CARD_FIELDS} }
    }
  }
}`

export function useNotifications() {
  const { subs, user } = useStore()
  const [items, setItems] = useState(null)
  const key = `zord_dismissed_${user?.id}`
  const [dismissed, setDismissed] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')) } catch { return new Set() }
  })

  useEffect(() => {
    let alive = true
    const ids = subs.filter((s) => s.media_type === 'anime').map((s) => s.anilist_id)
    if (!ids.length) { setItems([]); return }
    const now = Math.floor(Date.now() / 1000)
    gql(Q, { ids, from: now - 14 * 86400, to: now }, { ttl: 5 * 60 * 1000 })
      .then((d) => alive && setItems(d.Page.airingSchedules))
      .catch(() => alive && setItems([]))
    return () => { alive = false }
  }, [subs])

  const dismiss = useCallback((id) => {
    setDismissed((s) => {
      const n = new Set(s); n.add(id)
      localStorage.setItem(key, JSON.stringify([...n].slice(-500)))
      return n
    })
  }, [key])

  const clearAll = useCallback(() => (items || []).forEach((i) => dismiss(i.id)), [items, dismiss])

  const visible = items?.filter((i) => !dismissed.has(i.id)) ?? null
  return { items: visible, dismiss, clearAll }
}
