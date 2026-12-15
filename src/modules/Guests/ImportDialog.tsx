import { useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useEvent } from '../../store/event'
import { Button, Modal, toast } from '../../components/ui'
import { importGuests } from './guestActions'
import { buildGuests, columnsOf, FIELDS, matchColumns, sameName, type Field, type Sheet } from './importGuests'

const people = (n: number) => `${n} guest${n === 1 ? '' : 's'}`

/** Shows what each column will become before anything is added, so no allergy or meal choice goes missing. */
export const ImportGuests = ({ sheet, onClose }: { sheet: Sheet; onClose: () => void }) => {
  const guests = useEvent((s) => s.doc!.guests)
  const [head, setHead] = useState(sheet.head)
  const cols = useMemo(() => columnsOf({ rows: sheet.rows, head }), [sheet, head])
  const [map, setMap] = useState<Field[]>(() => matchColumns(cols, head >= 0))
  const [merge, setMerge] = useState(true)

  const { list, nameless } = useMemo(() => buildGuests(cols, map), [cols, map])
  const known = list.filter((i) => guests.some((g) => sameName(g.name, i.guest.name))).length
  const count = (f: (g: (typeof list)[number]['guest']) => unknown) => list.filter((i) => f(i.guest)).length
  const totals = [
    [count((g) => g.meal), 'with a meal choice'],
    [count((g) => g.dietary), 'with dietary needs or allergies'],
    [count((g) => g.needs), 'with access or seating needs'],
  ].filter(([n]) => n) as [number, string][]
  const skipped = cols.filter((c, i) => map[i] === 'skip' && c.values.some(Boolean))
  const updating = merge ? known : 0

  const headings = (on: boolean) => {
    const h = on ? Math.max(0, sheet.head) : -1
    setHead(h)
    setMap(matchColumns(columnsOf({ rows: sheet.rows, head: h }), on))
  }

  const go = () => {
    const r = importGuests(list, merge)
    toast([r.added && `Added ${people(r.added)}`, r.updated && `updated ${r.updated}`, r.unseated && `${r.unseated} couldn’t be seated at their table`].filter(Boolean).join(' · '))
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Check your columns"
      width="max-w-3xl"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!list.length} onClick={go}>
            {updating === list.length && updating ? `Update ${people(updating)}` : updating ? `Add ${list.length - updating}, update ${updating}` : `Add ${people(list.length)}`}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">Here’s what we think each column is. Change any that are wrong. Columns we don’t recognise are kept in each guest’s notes.</p>
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <table className="w-full table-fixed text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="w-[26%] px-3 py-2 font-medium">Your column</th>
              <th className="px-3 py-2 font-medium">For example</th>
              <th className="w-[42%] px-3 sm:w-[34%] py-2 font-medium">Import as</th>
            </tr>
          </thead>
          <tbody>
            {cols.map((c, i) => {
              const eg = [...new Set(c.values.filter(Boolean))].slice(0, 3).join(' · ')
              if (!c.heading && !eg) return null
              return (
                <tr key={i} className="border-b border-slate-100 last:border-0">
                  <td className="truncate px-3 py-1.5 font-medium" title={c.heading}>
                    {c.heading || `Column ${i + 1}`}
                  </td>
                  <td className="truncate px-3 py-1.5 text-slate-500" title={eg}>
                    {eg || 'Empty'}
                  </td>
                  <td className="px-2 py-1">
                    <select aria-label={`Import ${c.heading || `column ${i + 1}`} as`} className={`input cursor-pointer px-2 py-1 ${map[i] === 'skip' ? 'text-slate-400' : ''}`} value={map[i]} onChange={(e) => setMap(map.map((f, k) => (k === i ? (e.target.value as Field) : f)))}>
                      {FIELDS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 space-y-1.5 text-sm text-slate-600">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="accent-brand-600" checked={head >= 0} onChange={(e) => headings(e.target.checked)} />
          The first row is headings, not a guest
        </label>
        {known > 0 && (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-brand-600" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
            Update the {known} already on your list (same name) instead of adding them twice
          </label>
        )}
      </div>

      <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
        {list.length ? (
          <>
            <strong className="text-slate-800">{people(list.length)}</strong>
            {totals.map(([n, what]) => (
              <span key={what}>
                {' '}
                · {n} {what}
              </span>
            ))}
          </>
        ) : (
          'Choose which column has the names.'
        )}
      </div>
      {(nameless > 0 || skipped.length > 0) && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700">
          <AlertTriangle size={14} className="mt-px shrink-0" />
          <span>
            {nameless > 0 && `${nameless} row${nameless === 1 ? ' has' : 's have'} no name and won’t be added. `}
            {skipped.length > 0 && `Leaving out: ${skipped.map((c) => c.heading || 'an unnamed column').join(', ')}.`}
          </span>
        </p>
      )}
    </Modal>
  )
}
