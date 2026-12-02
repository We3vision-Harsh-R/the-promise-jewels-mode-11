import { useEffect, useState } from 'react'
import { Gem, Rotate3d } from 'lucide-react'
import * as rotationService from '@/features/rotation/rotation.api.js'
import { useToast } from '@/components/feedback/Toast.jsx'
import { useCan } from '@/features/rbac/permissionsContext.js'
import DataTable from '@/components/ui/DataTable.jsx'
import TableToolbar from '@/components/layout/TableToolbar.jsx'
import StatusFilterDropdown from '@/components/forms/StatusFilterDropdown.jsx'
import Button from '@/components/ui/Button.jsx'
import Badge from '@/components/ui/Badge.jsx'

const STATE_OPTIONS = [
  { value: 'all', label: 'All collections' },
  { value: true, label: 'Rotation enabled' },
  { value: false, label: 'Rotation disabled' },
]

export default function RotationPage() {
  const { notify } = useToast()
  const canEdit = useCan('rotation', 'edit')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [stateFilter, setStateFilter] = useState('all')
  const [brandFilter, setBrandFilter] = useState('all')
  // Ids whose change is on its way to the server, so a row cannot be flipped twice at once.
  const [pending, setPending] = useState(() => new Set())

  useEffect(() => {
    let cancelled = false

    rotationService
      .listRotation()
      .then((data) => { if (!cancelled) setRows(data) })
      .catch((err) => {
        if (cancelled) return
        setError(err.message || 'Failed to load collections.')
        notify(err.message || 'Failed to load collections.', { tone: 'error' })
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [notify])

  async function toggle(row) {
    const enabled = !row.rotationEnabled
    setPending((current) => new Set(current).add(row.id))
    // Shown at once; put back below if the server refuses.
    setRows((current) => current.map((r) => (r.id === row.id ? { ...r, rotationEnabled: enabled } : r)))

    try {
      await rotationService.setRotation(row.id, enabled)
      notify(enabled ? `Rotation enabled for ${row.name}.` : `Rotation disabled for ${row.name}.`)
    } catch (err) {
      setRows((current) => current.map((r) => (r.id === row.id ? { ...r, rotationEnabled: !enabled } : r)))
      notify(err.message || 'Could not change rotation.', { tone: 'error' })
    } finally {
      setPending((current) => {
        const next = new Set(current)
        next.delete(row.id)
        return next
      })
    }
  }

  const brandOptions = [
    { value: 'all', label: 'All brands' },
    ...[...new Map(rows.filter((r) => r.brand).map((r) => [r.brand.id, r.brand])).values()].map((b) => ({
      value: b.id,
      label: b.name,
    })),
  ]

  const filtered = rows
    .filter((r) => r.name.toLowerCase().includes(search.toLowerCase()))
    .filter((r) => stateFilter === 'all' || r.rotationEnabled === stateFilter)
    .filter((r) => brandFilter === 'all' || r.brand?.id === brandFilter)

  const columns = [
    {
      key: 'cover', header: 'Image', headClassName: 'w-16',
      render: (r) => (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ink-50 text-ink-400">
          {r.coverUrl ? <img src={r.coverUrl} alt={r.name} className="h-full w-full object-cover" /> : <Gem size={15} />}
        </div>
      ),
    },
    {
      key: 'name', header: 'Collection',
      render: (r) => (
        <div>
          <p className="font-medium text-ink-900">{r.name}</p>
          <p className="text-xs text-ink-400">/{r.slug}</p>
        </div>
      ),
    },
    { key: 'brand', header: 'Brand', render: (r) => <span className="text-ink-600">{r.brand?.name || '-'}</span> },
    {
      key: 'live', header: 'Collection',
      render: (r) => <Badge dark tone={r.isActive ? 'emerald' : 'ink'}>{r.isActive ? 'active' : 'inactive'}</Badge>,
    },
    {
      key: 'rotation', header: 'Rotation',
      render: (r) => <Badge dark tone={r.rotationEnabled ? 'brass' : 'ink'}>{r.rotationEnabled ? 'Enabled' : 'Disabled'}</Badge>,
    },
    {
      key: 'actions', header: '', headClassName: 'w-32',
      render: (r) => (
        <div className="flex justify-end">
          {r.rotationEnabled ? (
            <Button variant="ghost" size="sm" disabled={!canEdit || pending.has(r.id)} onClick={() => toggle(r)}>
              Disable
            </Button>
          ) : (
            <Button size="sm" icon={Rotate3d} disabled={!canEdit || pending.has(r.id)} onClick={() => toggle(r)}>
              Enable
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      {error && !loading && (
        <div className="rounded-lg border border-rose/30 bg-rose/5 px-4 py-3 text-sm text-rose">
          Couldn't load collections: {error}
        </div>
      )}

      <DataTable
        rows={filtered}
        loading={loading}
        columns={columns}
        emptyProps={{
          title: 'No collections yet',
          description: 'Add a collection under Management > Collections and it appears here, with rotation disabled.',
        }}
        toolbar={
          <TableToolbar
            dark
            search={search}
            onSearchChange={setSearch}
            placeholder="Search collections…"
            filters={
              <>
                <StatusFilterDropdown value={brandFilter} onChange={setBrandFilter} options={brandOptions} />
                <StatusFilterDropdown value={stateFilter} onChange={setStateFilter} options={STATE_OPTIONS} />
              </>
            }
          />
        }
      />
    </div>
  )
}
