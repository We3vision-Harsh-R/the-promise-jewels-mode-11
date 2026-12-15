import { useEffect, useState } from 'react'

import {
  getPublicCollection,
  listPublicCollections,
} from '@/features/collections/collection.api.js'
import { registerCacheClearer, useContentTick } from '@/services/contentSync.js'

// A page that was left open (a tab in the background, a phone that went to
// sleep) only hears about an admin change if the admin panel was open in the
// same browser. So when the visitor comes back to such a page, it asks again
// -- but only if it has been away a while, so flicking between tabs costs
// nothing. The server answers from its own memory, so this is cheap.
const AWAY_MS = 20_000

function useRefreshOnReturn(refresh) {
  useEffect(() => {
    let hiddenAt = 0
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
      } else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) {
        hiddenAt = 0
        refresh()
      }
    }
    // pageshow also fires when the browser restores the page from its back/forward cache.
    const onShow = (event) => {
      if (event.persisted) refresh()
    }
    document.addEventListener('visibilitychange', onChange)
    window.addEventListener('pageshow', onShow)
    return () => {
      document.removeEventListener('visibilitychange', onChange)
      window.removeEventListener('pageshow', onShow)
    }
  }, [refresh])
}

// GET /collections returns the same payload for every visitor and the grid
// mounts on more than one route, so the in-flight promise is cached at module
// scope — they share ONE request instead of each firing its own. A collection
// edited in the admin therefore needs a reload to appear, which is the right
// trade-off for a public marketing site (same call as usePublicSettings.js).
let listPromise = null
let listFetchedAt = 0

registerCacheClearer(() => {
  listPromise = null
})

// Shared for a short while only, so a collection saved in the admin panel shows
// up on the next page visit instead of waiting for a full reload.
const SHARE_FOR_MS = 30_000

function fetchPublicCollections() {
  // The .catch lives inside the cached promise so a failed request resolves to
  // null for every consumer rather than becoming an unhandled rejection.
  if (!listPromise || Date.now() - listFetchedAt > SHARE_FOR_MS) {
    listFetchedAt = Date.now()
    listPromise = listPublicCollections().catch(() => null)
  }
  return listPromise
}

/**
 * Every active collection, in admin display order.
 *
 * Returns `{ collections, loading }`. `collections` is empty both before the
 * request resolves and when it fails — callers fall back to the tiles bundled
 * with the site in that case, so an API outage never blanks a public page.
 */
export default function usePublicCollections() {
  const [collections, setCollections] = useState([])
  const [loading, setLoading] = useState(true)
  const tick = useContentTick()
  const [returned, setReturned] = useState(0)

  useRefreshOnReturn(() => {
    listPromise = null
    setReturned((n) => n + 1)
  })

  useEffect(() => {
    let cancelled = false

    fetchPublicCollections().then((rows) => {
      if (cancelled) return
      setCollections(Array.isArray(rows) ? rows : [])
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [tick, returned])

  return { collections, loading }
}

/**
 * One collection by slug, for the details page.
 *
 * `collection` is null while loading AND when the slug is not a collection at
 * all — the details page also answers to the legacy category and brand slugs,
 * so "not found" has to be an ordinary result the caller can fall through on
 * rather than an error. `loading` is what distinguishes the two.
 */
export function usePublicCollection(slug) {
  // The slug the stored result belongs to is kept WITH it, so "is this result
  // current?" is derived at render rather than reset inside the effect. That
  // reset would be a setState in an effect body — a cascading render, and the
  // one thing that would let the previous collection show for a frame under
  // the new slug's heading.
  const [state, setState] = useState({ slug: null, collection: null })
  const tick = useContentTick()
  const [returned, setReturned] = useState(0)

  useRefreshOnReturn(() => setReturned((n) => n + 1))

  useEffect(() => {
    if (!slug) return undefined
    let cancelled = false

    getPublicCollection(slug)
      .catch(() => null)
      .then((row) => {
        if (cancelled) return
        setState({ slug, collection: row })
      })

    return () => {
      cancelled = true
    }
  }, [slug, tick, returned])

  const settled = !slug || state.slug === slug

  return {
    collection: slug && settled ? state.collection : null,
    loading: !settled,
  }
}
