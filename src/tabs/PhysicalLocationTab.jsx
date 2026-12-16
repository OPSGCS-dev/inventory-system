import { Fragment, useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import { supabase } from '../supabaseClient'
import { shortProjectName } from '../utils'
import {
  BARN, INCOMING_BG, NRG, OFFICE, STORAGE, addToRequiredInventory, allLocationKeys, downloadCsv, hasSiteStock, locLabel, offSiteUnits, ownedBy, parseLocKey,
  qtyAt, rpcErrorText, siteKey, usableAt,
} from '../stockUtils'

// Where every part physically sits: Oshawa, the Barn, the Office, or on an entity's own site (an entity
// that has no site -- FLOPS, Firelight -- has no column here).
// A site can only hold parts that entity owns, so moving a part between sites means
// transferring ownership first (Stock Transfer on the Ownership tab, which moves them
// together). Update Location moves units between places; Record Part Use takes units out.
import PartDescription from './PartDescription'
import { UseTransferDialog } from './StockLocationDialogs'

function PhysicalLocationTab({
  canEdit,
  projects,
  parts,
  users,
  stockItems,
  stockLoading,
  loadError,
  reloadStock,
  reloadPurchaseRequests,
  focusGcsId,
  onFocusDone,
  onShowOwnership,
  incomingByKey,
}) {
  const [view, setView] = useState('places')
  const [mode, setMode] = useState(null) // null | 'move' | 'use'
  const [status, setStatus] = useState(null)
  const [gcsFilter, setGcsFilter] = useState('')
  const [placeFilter, setPlaceFilter] = useState('')
  const [search, setSearch] = useState('')
  const [note, setNote] = useState('')
  const [moves, setMoves] = useState({}) // gcs -> { from, to, qty }
  const [uses, setUses] = useState({}) // gcs -> { from, entity, qty }
  const [transferFor, setTransferFor] = useState(null) // gcs id while the "transfer first" prompt is open (in the current mode)
  const [busy, setBusy] = useState(null)

  function flash(msg, ok) {
    setStatus({ ok, msg })
    setTimeout(() => setStatus(null), ok ? 3500 : 9000)
  }

  // Oshawa, Barn, Office, NRG, then each site. A site that holds nothing and belongs to an entity with no site is
  // left out; one that still has units on it (before add_office_location.sql moves them) is shown so they can be seen.
  const keys = useMemo(() => {
    const leftovers = projects
      .filter((p) => !hasSiteStock(p))
      .map((p) => siteKey(p.id))
      .filter((k) => stockItems.some((i) => qtyAt(i, k) > 0))
    return [...allLocationKeys(projects), ...leftovers]
  }, [projects, stockItems])
  const placeCols = keys
  const colHead = (k) =>
    k === STORAGE ? 'Oshawa' : k === BARN ? 'Barn' : k === OFFICE ? 'Office' : k === NRG ? 'NRG' : shortProjectName(projects.find((p) => siteKey(p.id) === k)?.name || '')
  const label = (k) => locLabel(k, projects)

  const items = useMemo(() => {
    let list = stockItems
    if (placeFilter) list = list.filter((i) => qtyAt(i, placeFilter) > 0)
    if (gcsFilter) list = list.filter((i) => String(i.gcs_id) === gcsFilter)
    // Search: every word typed has to appear somewhere in the part's number, part ID, description, maker or maker's part number.
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length) {
      list = list.filter((i) => {
        const hay = [i.gcs_id, i.part?.gcs_part_id, i.part?.description, i.part?.manufacturer, i.part?.manufacturer_part_number]
          .filter((v) => v !== null && v !== undefined)
          .join(' ')
          .toLowerCase()
        return words.every((w) => hay.includes(w))
      })
    }
    return list
  }, [stockItems, placeFilter, gcsFilter, search])
  const gcsOptions = useMemo(() => stockItems.map((i) => i.gcs_id).sort((a, b) => a - b), [stockItems])

  useEffect(() => {
    if (focusGcsId === null || focusGcsId === undefined || stockLoading) return undefined
    document.getElementById(`loc-row-${focusGcsId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const t = setTimeout(() => onFocusDone?.(), 2600)
    return () => clearTimeout(t)
  }, [focusGcsId, stockLoading, onFocusDone])

  function showView(next) {
    setMode(null)
    setStatus(null)
    setView(next)
  }
  function startMode(next) {
    setView('places')
    setMoves({})
    setUses({})
    setNote('')
    setMode(mode === next ? null : next)
  }

  // Spares on issued POs that haven't been received yet. When the PO's parts are received they land at the
  // entity's home place (its own site, or Oshawa if it has none), so that is where they are shown, in yellow:
  // gcs -> place key -> { qty, pos }. Not shown while moving or using units, which work on real stock only.
  const incomingByPlace = useMemo(() => {
    const map = new Map()
    if (!incomingByKey) return map
    for (const [key, entry] of incomingByKey) {
      const [pid, gcs] = key.split(':').map(Number)
      const project = projects.find((p) => p.id === pid)
      if (!project) continue
      const place = hasSiteStock(project) ? siteKey(pid) : STORAGE
      const byPlace = map.get(gcs) || new Map()
      const cur = byPlace.get(place) || { qty: 0, pos: [] }
      cur.qty += entry.qty
      cur.pos.push(...entry.pos)
      byPlace.set(place, cur)
      map.set(gcs, byPlace)
    }
    return map
  }, [incomingByKey, projects])
  const incomingHere = (item, k) => (mode ? null : incomingByPlace.get(item.gcs_id)?.get(k) || null)
  const incomingTitle = (inc) =>
    `Includes ${inc.pos.map((p) => `${p.qty} on ${p.label}`).join(', ')} — issued but not received yet, so not on the shelf`
  const hasIncoming = !mode && items.some((i) => incomingByPlace.has(i.gcs_id))

  const incomingExtra = (item) => (mode ? 0 : keys.reduce((s, k) => s + (incomingByPlace.get(item.gcs_id)?.get(k)?.qty || 0), 0))
  const occupied = (item) => keys.filter((k) => qtyAt(item, k) > 0)

  // ---- Update Location ----
  // An entity's shelf only holds what that entity owns, so a move onto a shelf the units' owner doesn't hold is
  // not refused any more: the row offers the Stock Transfer that makes the receiving entity the owner first
  // (`plan`, shared with Record Part Use). From one entity's shelf to another's the transfer IS the move (owner and
  // place change together, `completes`); from a shared place it only hands over what the shelf's entity is short
  // of, and the move follows.
  function moveState(item) {
    const from = occupied(item)
    const m = moves[item.gcs_id] || {}
    const fromKey = m.from && from.includes(m.from) ? m.from : from.length === 1 ? from[0] : ''
    const toKey = m.to || ''
    const q = Number(m.qty) || 0
    let plan = null
    const f = fromKey ? parseLocKey(fromKey) : null
    const t = toKey ? parseLocKey(toKey) : null
    if (f && t && t.location === 'site' && q > 0 && !(f.location === 'site' && f.projectId === t.projectId)) {
      const toProject = projects.find((p) => p.id === t.projectId)
      if (q > qtyAt(item, fromKey)) {
        plan = { problem: `Only ${qtyAt(item, fromKey)} in ${label(fromKey)}.` }
      } else if (f.location === 'site') {
        const A = projects.find((p) => p.id === f.projectId)
        const avail = usableAt(item, f.projectId, fromKey)
        plan = {
          toProject, need: q, sendFrom: 'site', sendTo: 'site', fromKey, destKey: toKey, completes: true,
          senders: avail >= q ? [{ project: A, avail }] : [],
          problem: avail >= q ? null : `${shortProjectName(A?.name || '')} owns only ${avail} of the units on its shelf.`,
          text: `${label(fromKey)} holds units ${shortProjectName(A?.name || '')} owns, and ${shortProjectName(toProject.name)}'s shelf can only hold units ${shortProjectName(toProject.name)} owns. To put ${q} there, transfer them from ${shortProjectName(A?.name || '')} to ${shortProjectName(toProject.name)}: the owner and the place change together, and a PO is created.`,
          button: `Transfer ${q} from ${shortProjectName(A?.name || '')} to ${shortProjectName(toProject.name)}…`,
        }
      } else {
        const short = Math.max(0, q - offSiteUnits(item, t.projectId))
        if (short > 0) {
          const senders = projects.filter((p) => p.id !== t.projectId).map((p) => ({ project: p, avail: usableAt(item, p.id, fromKey) })).filter((s) => s.avail > 0)
          plan = {
            toProject, need: short, sendFrom: f.location, sendTo: f.location, fromKey, destKey: fromKey, completes: false, senders,
            problem: senders.reduce((s, x) => s + x.avail, 0) < short ? `${shortProjectName(toProject.name)} owns ${q - short} that can go on its shelf, and no other entity has enough in ${label(fromKey)} to hand over the other ${short}.` : null,
            text: `${shortProjectName(toProject.name)}'s shelf can only hold units ${shortProjectName(toProject.name)} owns, and it owns ${q - short} that aren't on it yet. ${short} more ${short === 1 ? 'has' : 'have'} to be transferred to it first (they stay in ${label(fromKey)}); then the move can be saved.`,
            button: `Transfer ${short} to ${shortProjectName(toProject.name)}…`,
          }
        }
      }
    }
    return { from, fromKey, toKey, qty: m.qty ?? '', q, plan }
  }
  function setMove(gcs, patch) {
    setMoves((prev) => ({ ...prev, [gcs]: { ...(prev[gcs] || {}), ...patch } }))
  }
  function toOptionState(item, fromKey, k) {
    if (k === fromKey) return { disabled: true, why: '' }
    const { location, projectId } = parseLocKey(k)
    if (location === 'site') {
      if (!hasSiteStock(projects.find((p) => p.id === projectId))) return { disabled: true, why: ' (no on-site shelf)' }
      if (fromKey.startsWith('site:')) return { disabled: false, why: ' (by transfer)' }
      if (offSiteUnits(item, projectId) <= 0) return { disabled: false, why: ' (owns none yet, by transfer)' }
    }
    return { disabled: false, why: '' }
  }
  async function doMove(item) {
    const { fromKey, toKey, qty, plan } = moveState(item)
    const q = Number(qty)
    if (!note.trim()) return flash('A reason is required before saving.', false)
    if (!fromKey || !toKey) return flash('Choose where the units are now and where they are going.', false)
    if (!q || q <= 0) return flash('Enter a quantity greater than zero.', false)
    if (plan) return flash(plan.problem || 'The entity that shelf belongs to has to own these units first. Use the transfer button under the row.', false)
    const f = parseLocKey(fromKey), t = parseLocKey(toKey)
    setBusy(item.gcs_id)
    const { error } = await supabase.rpc('fn_move_location', {
      p_part: item.gcs_id, p_from_loc: f.location, p_from_project: f.projectId,
      p_to_loc: t.location, p_to_project: t.projectId, p_qty: q, p_note: note.trim(),
    })
    setBusy(null)
    if (error) {
      console.error(error)
      return flash(rpcErrorText(error, 'Could not move the units.'), false)
    }
    setMoves((prev) => ({ ...prev, [item.gcs_id]: {} }))
    flash('Location updated.', true)
    await reloadStock()
  }

  // ---- Record Part Use ----
  // A use is charged to the entity it is FOR ("Used for"), and that entity has to own the units. If it doesn't,
  // the row offers to transfer the missing units to it first (Stock Transfer, which also writes the PO between
  // the entities), so a site only ever uses parts it owns.
  function usageRow(item) {
    const from = occupied(item)
    const u = uses[item.gcs_id] || {}
    const fromKey = u.from && from.includes(u.from) ? u.from : from.length === 1 ? from[0] : ''
    const fromLoc = fromKey ? parseLocKey(fromKey) : null
    // from an entity's own shelf the use defaults to that entity; from Oshawa / Barn / Office / NRG it has to be chosen
    const entityId = u.entity ? u.entity : fromLoc?.location === 'site' ? String(fromLoc.projectId) : ''
    const entity = projects.find((p) => String(p.id) === String(entityId)) || null
    const q = Number(u.qty) || 0
    const usable = entity && fromKey ? usableAt(item, entity.id, fromKey) : 0
    const short = entity && fromKey && q > 0 ? Math.max(0, q - usable) : 0
    const shelfOf = fromLoc?.location === 'site' ? projects.find((p) => p.id === fromLoc.projectId) : null
    // What it takes to make the use possible: the Stock Transfer that makes the entity the owner first (`plan`).
    // From another entity's shelf the owner of that shelf hands the units over (they go to the using entity's own
    // shelf, or to Oshawa if it has none); from a shared place, other entities with units there hand over the
    // missing ones and the units stay where they are.
    const name = entity ? shortProjectName(entity.name) : ''
    let plan = null
    if (entity && fromKey && q > qtyAt(item, fromKey)) {
      // asking for more than the place holds: transfer nothing, or the transfers would go through and the use then fail
      plan = { problem: `Only ${qtyAt(item, fromKey)} in ${label(fromKey)}.` }
    } else if (short > 0) {
      if (shelfOf && entity.id !== shelfOf.id) {
        const avail = usableAt(item, shelfOf.id, fromKey)
        const toShelf = hasSiteStock(entity)
        plan = {
          toProject: entity, need: short, sendFrom: 'site', sendTo: toShelf ? 'site' : 'storage', fromKey, destKey: toShelf ? siteKey(entity.id) : STORAGE, continues: true,
          senders: avail >= short ? [{ project: shelfOf, avail }] : [],
          problem: avail >= short ? null : `${shortProjectName(shelfOf.name)} owns only ${avail} of the units on its shelf.`,
          text: `${label(fromKey)} holds units ${shortProjectName(shelfOf.name)} owns, and a use is charged to the entity that owns the units. Transfer ${short} from ${shortProjectName(shelfOf.name)} to ${name} first${toShelf ? '' : ` (${name} has no shelf, so they are recorded as going to Oshawa and used from there)`}.`,
          button: `Transfer ${short} from ${shortProjectName(shelfOf.name)} to ${name}…`,
          extra: toShelf ? '' : `${name} has no on-site shelf, so the History will show the units passing through Oshawa on their way to being used, although they never left the site.`,
        }
      } else if (shelfOf) {
        plan = { problem: `${name} owns only ${usable} of the units on its shelf.` }
      } else {
        const senders = projects.filter((p) => p.id !== entity.id).map((p) => ({ project: p, avail: usableAt(item, p.id, fromKey) })).filter((s) => s.avail > 0)
        plan = {
          toProject: entity, need: short, sendFrom: fromLoc.location, sendTo: fromLoc.location, fromKey, destKey: fromKey, senders,
          problem: senders.reduce((sum, s) => sum + s.avail, 0) < short ? `${name} can use ${usable} from ${label(fromKey)}, and no other entity has enough there to hand over the other ${short}.` : null,
          text: `${name} owns ${usable} of part ${item.gcs_id} that can be used from ${label(fromKey)}, so ${short} more ${short === 1 ? 'has' : 'have'} to be transferred to it before this use can be recorded.`,
          button: `Transfer ${short} to ${name}…`,
        }
      }
    }
    return { from, fromKey, fromLoc, entity, entityId, qty: u.qty ?? '', q, usable, short, plan, ok: Boolean(entity && fromKey && q > 0 && short === 0) }
  }
  function setUse(gcs, patch) {
    setUses((prev) => ({ ...prev, [gcs]: { ...(prev[gcs] || {}), ...patch } }))
  }
  async function doUse(item) {
    const { fromLoc, entity, qty, ok } = usageRow(item)
    const q = Number(qty)
    if (!note.trim()) return flash('A reason is required before saving.', false)
    if (!fromLoc) return flash('Choose where the units were used from.', false)
    if (!entity) return flash('Choose which entity the part was used for.', false)
    if (!q || q <= 0) return flash('Enter a quantity greater than zero.', false)
    if (!ok) return flash(`${shortProjectName(entity.name)} doesn't own enough of these to use here. Transfer the missing units to it first.`, false)
    setBusy(item.gcs_id)
    const { error } = await supabase.rpc('fn_record_use', {
      p_part: item.gcs_id, p_location: fromLoc.location, p_owner: entity.id, p_qty: q, p_note: note.trim(),
    })
    setBusy(null)
    if (error) {
      console.error(error)
      return flash(rpcErrorText(error, 'Could not record the use.'), false)
    }
    setUses((prev) => ({ ...prev, [item.gcs_id]: {} }))
    flash('Part use recorded.', true)
    await reloadStock()
  }
  // The "transfer first" prompt (Record Part Use and Update Location): one Stock Transfer per sending entity, from
  // plan.sendFrom to plan.sendTo (the same shared place, or one shelf to another), after adding the part to the
  // receiver's Required Inventory if it didn't use it. Stops at the first refusal and says what had already been
  // done. `after` is the message to finish with and what to do to the row once it worked.
  async function runTransfer(item, plan, sends, successText, onWorked) {
    const toId = plan.toProject.id
    setBusy(item.gcs_id)
    const done = []
    let failure = null
    if (!item.perProject[toId]) {
      const err = await addToRequiredInventory(toId, item.gcs_id)
      if (err) failure = `Could not add the part to ${shortProjectName(plan.toProject.name)}'s Required Inventory: ${err.message}`
    }
    for (const s of sends) {
      if (failure) break
      const { data: journalId, error } = await supabase.rpc('fn_stock_transfer', {
        p_part: item.gcs_id, p_from: s.from, p_to: toId, p_qty: s.qty, p_note: note.trim(), p_from_loc: plan.sendFrom, p_to_loc: plan.sendTo,
      })
      if (error) {
        console.error(error)
        failure = rpcErrorText(error, 'Could not record the transfer.')
        break
      }
      let poNumber = null
      if (journalId) {
        const { data: entry } = await supabase.from('inventory_journal').select('note').eq('id', journalId).maybeSingle()
        poNumber = entry?.note?.match(/PO-[0-9A-Za-z-]+/)?.[0] ?? null
      }
      done.push(`${s.qty} from ${shortProjectName(projects.find((p) => p.id === s.from)?.name || '')}${poNumber ? ` (${poNumber})` : ''}`)
    }
    setBusy(null)
    setTransferFor(null)
    const doneText = done.length ? `Transferred ${done.join(', ')} to ${shortProjectName(plan.toProject.name)}.` : ''
    if (failure) flash(`${doneText ? doneText + ' Then stopped: ' : ''}${failure}`, false)
    else {
      flash(`${doneText} ${successText}`, true)
      onWorked?.()
    }
    await reloadStock()
    if (done.length) reloadPurchaseRequests?.()
  }

  // ---- export ----
  // Exports what the Location dropdown is set to: one place (Oshawa, the Barn, the Office, or an entity's
  // own site), or every place when it's on "All locations". Only that place's rows are written.
  function exportCsv() {
    const date = new Date().toISOString().slice(0, 10)
    const exportKeys = placeFilter ? [placeFilter] : keys
    const rows = []
    for (const item of items) {
      for (const k of exportKeys) {
        const q = qtyAt(item, k)
        if (q > 0) {
          rows.push({
            'GCS P/N': item.gcs_id,
            'Part ID': item.part?.gcs_part_id || '',
            Description: item.part?.description || '',
            Location: label(k),
            Quantity: q,
          })
        }
      }
    }
    const slug = placeFilter ? '-' + label(placeFilter).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : ''
    downloadCsv(`physical-locations${slug}-${date}.csv`, Papa.unparse(rows))
  }

  const extraCols = mode === 'move' ? 4 : mode === 'use' ? 4 : 0
  const baseCols = 2 + placeCols.length + 1

  return (
    <>
      <div className="card">
        <div className="edit-toolbar">
          <button className={view === 'places' && !mode ? 'btn-primary' : 'btn-secondary'} onClick={() => showView('places')}>
            Physical Location
          </button>
          {canEdit && (
            <>
              <button className={mode === 'move' ? 'btn-primary' : 'btn-secondary'} onClick={() => startMode('move')}>
                Update Location
              </button>
              <button className={mode === 'use' ? 'btn-primary' : 'btn-secondary'} onClick={() => startMode('use')}>
                Record Part Use
              </button>
            </>
          )}
        </div>
        {mode && (
          <div className="edit-toolbar" style={{ marginTop: 8 }}>
            <input type="text" placeholder={mode === 'move' ? 'Reason for this move (required)' : 'Reason for this use: say where it was used, site or ticket (required)'} value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn-secondary" onClick={() => startMode(mode)}>Done</button>
          </div>
        )}
        {(status || loadError) && <div className={'status ' + (status && status.ok ? 'ok' : 'err')}>{status ? status.msg : loadError}</div>}
      </div>

      {view === 'places' && (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <h2>
                {mode === 'move' ? 'Update Location' : mode === 'use' ? 'Record Part Use' : 'Physical Location'} {stockLoading ? '' : `(${items.length})`}
              </h2>
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 280 }}
                placeholder="Search part number, description, maker…" aria-label="Search parts" />
              <div className="project-select-wrap" style={{ maxWidth: 280, flex: 'none' }}>
                <select value={placeFilter} onChange={(e) => setPlaceFilter(e.target.value)} title="Show only the parts that have units in this place">
                  <option value="">All locations</option>
                  {keys.map((k) => <option value={k} key={k}>{label(k)}</option>)}
                </select>
              </div>
              {!mode && (
                <button className="btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={exportCsv} disabled={stockLoading || items.length === 0}
                  title={placeFilter ? `Export only what is in ${label(placeFilter)}` : 'Export every location'}>
                  {placeFilter ? `Export CSV (${label(placeFilter)})` : 'Export CSV'}
                </button>
              )}
            </div>
            {!mode && (
              <p className="sub" style={{ margin: 0 }}>
                Where each part physically is: Oshawa, the Barn, the Office, or on an entity&apos;s on-site shelf (which can only hold parts that entity owns). Click a part to see who owns it.
                {hasIncoming && (
                  <> <span style={{ background: INCOMING_BG, padding: '0 6px', borderRadius: 3 }}>Yellow</span> numbers include spares on issued POs that haven&apos;t been received yet; they are counted where they will land (the entity&apos;s on-site shelf, or Oshawa), but aren&apos;t on the shelf until the PO&apos;s parts are marked received.</>
                )}
              </p>
            )}
            {mode === 'move' && (
              <p className="sub" style={{ margin: 0 }}>
                Move units between places. Ownership doesn&apos;t change, and an entity&apos;s on-site shelf can only hold units that entity owns. If you pick a shelf whose entity doesn&apos;t own the units, the row offers the Stock Transfer that makes it the owner first (from another entity&apos;s shelf the transfer is the move itself), and creates the PO.
              </p>
            )}
            {mode === 'use' && (
              <p className="sub" style={{ margin: 0 }}>
                Take units out where they were used. Choose the entity the part was used for: its own count goes down, and a site only uses parts it owns. If that entity doesn&apos;t own enough, the row offers to transfer the missing units to it first (which also creates the PO between the entities); record the use once that is done.
              </p>
            )}
          </div>

          {stockLoading ? (
            <div className="empty">Loading...</div>
          ) : (
            <div className="sheet-wrap">
              <table className="sheet" style={{ minWidth: 70 + 180 + placeCols.length * 78 + 80 + (extraCols ? 70 + 520 : 0) }}>
                <colgroup>
                  <col className="col-rowhead" style={{ width: '70px' }} />
                  <col style={{ width: '180px' }} />
                  {placeCols.map((k) => <col key={k} style={{ width: `${70 / placeCols.length}%` }} />)}
                  <col style={{ width: '6%' }} />
                  {mode === 'move' && (<><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /><col style={{ width: '5%' }} /><col style={{ width: '6%' }} /></>)}
                  {mode === 'use' && (<><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /><col style={{ width: '5%' }} /><col style={{ width: '6%' }} /></>)}
                </colgroup>
                <thead>
                  <tr className="header-row">
                    <th className="row-head">GCS P/N</th>
                    <th>Description</th>
                    {placeCols.map((k) => (
                      <th key={k} className="center-cell" title={label(k)} style={placeFilter === k ? { background: '#dbeafe' } : undefined}>
                        {colHead(k)}
                      </th>
                    ))}
                    <th className="center-cell total-col">Total</th>
                    {mode === 'move' && (<><th className="center-cell">From</th><th className="center-cell">To</th><th className="center-cell">Qty</th><th className="center-cell"></th></>)}
                    {mode === 'use' && (<><th className="center-cell">Used from</th><th className="center-cell">Used for</th><th className="center-cell">Qty</th><th className="center-cell"></th></>)}
                  </tr>
                  <tr className="filter-row">
                    <th className="row-head">
                      <select value={gcsFilter} onChange={(e) => setGcsFilter(e.target.value)}>
                        <option value="">All</option>
                        {gcsOptions.map((id) => <option value={id} key={id}>{id}</option>)}
                      </select>
                    </th>
                    <th colSpan={baseCols - 1 + extraCols}></th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td className="empty" colSpan={baseCols + extraCols}>
                        {gcsFilter || placeFilter || search.trim() ? 'No parts match your filter.' : 'No parts yet.'}
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => {
                      const total = keys.reduce((s, k) => s + qtyAt(item, k), 0)
                      const clickable = !mode
                      const mv = mode === 'move' ? moveState(item) : null
                      const us = mode === 'use' ? usageRow(item) : null
                      return (
                        <Fragment key={item.gcs_id}>
                        <tr id={`loc-row-${item.gcs_id}`}
                          className={[clickable ? 'row-link' : '', focusGcsId === item.gcs_id ? 'row-focus' : ''].filter(Boolean).join(' ') || undefined}
                          onClick={clickable ? () => onShowOwnership?.(item.gcs_id) : undefined}
                          onKeyDown={clickable ? (e) => { if (e.key === 'Enter') onShowOwnership?.(item.gcs_id) } : undefined}
                          tabIndex={clickable ? 0 : undefined}
                          title={clickable ? 'Show who owns this part' : undefined}>
                          <td className="row-head">{item.gcs_id}</td>
                          <td><PartDescription text={item.part?.description || '—'} /></td>
                          {placeCols.map((k) => {
                            const q = qtyAt(item, k)
                            const inc = incomingHere(item, k)
                            return (
                              <td key={k} className="center-cell" title={inc ? incomingTitle(inc) : undefined}
                                style={inc ? { background: INCOMING_BG } : placeFilter === k && q > 0 ? { background: '#dbeafe' } : undefined}>
                                {q + (inc ? inc.qty : 0) > 0 ? q + (inc ? inc.qty : 0) : '—'}
                              </td>
                            )
                          })}
                          <td className="center-cell total-col" style={incomingExtra(item) > 0 ? { background: INCOMING_BG } : undefined}>{total + incomingExtra(item)}</td>
                          {mode === 'move' && (
                            <>
                              <td className="center-cell">
                                <select value={mv.fromKey} onChange={(e) => setMove(item.gcs_id, { from: e.target.value, to: '' })}>
                                  <option value="">{mv.from.length ? 'Choose…' : 'No units'}</option>
                                  {mv.from.map((k) => <option value={k} key={k}>{label(k)} ({qtyAt(item, k)})</option>)}
                                </select>
                              </td>
                              <td className="center-cell">
                                <select value={mv.toKey} disabled={!mv.fromKey} onChange={(e) => setMove(item.gcs_id, { to: e.target.value })}>
                                  <option value="">Choose…</option>
                                  {keys.map((k) => {
                                    const s = toOptionState(item, mv.fromKey, k)
                                    return <option value={k} key={k} disabled={s.disabled}>{label(k)}{s.why}</option>
                                  })}
                                </select>
                              </td>
                              <td className="center-cell">
                                <input type="number" min="0" value={mv.qty} onChange={(e) => setMove(item.gcs_id, { qty: e.target.value })} />
                              </td>
                              <td className="center-cell">
                                <button className="btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={() => doMove(item)}
                                  title={mv.plan ? 'The units have to be transferred to the entity that shelf belongs to first' : undefined}
                                  disabled={busy === item.gcs_id || !note.trim() || !mv.fromKey || !mv.toKey || !mv.qty || Boolean(mv.plan)}>
                                  {busy === item.gcs_id ? 'Saving…' : 'Move'}
                                </button>
                              </td>
                            </>
                          )}
                          {mode === 'use' && (
                            <>
                              <td className="center-cell">
                                <select value={us.fromKey} onChange={(e) => setUse(item.gcs_id, { from: e.target.value, entity: '' })}>
                                  <option value="">{us.from.length ? 'Choose…' : 'No units'}</option>
                                  {us.from.map((k) => <option value={k} key={k}>{label(k)} ({qtyAt(item, k)})</option>)}
                                </select>
                              </td>
                              <td className="center-cell">
                                <select value={us.entityId} disabled={!us.fromKey} onChange={(e) => setUse(item.gcs_id, { entity: e.target.value })}>
                                  <option value="">Choose…</option>
                                  {projects.map((p) => <option value={p.id} key={p.id}>{shortProjectName(p.name)} (owns {ownedBy(item, p.id)})</option>)}
                                </select>
                              </td>
                              <td className="center-cell">
                                <input type="number" min="0" value={us.qty} onChange={(e) => setUse(item.gcs_id, { qty: e.target.value })} />
                              </td>
                              <td className="center-cell">
                                <button className="btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={() => doUse(item)}
                                  title={us.short > 0 ? `${shortProjectName(us.entity.name)} doesn't own enough of these here yet. Transfer them first.` : undefined}
                                  disabled={busy === item.gcs_id || !note.trim() || !us.ok}>
                                  {busy === item.gcs_id ? 'Saving…' : 'Record Use'}
                                </button>
                              </td>
                            </>
                          )}
                        </tr>
                        {(mv || us)?.plan && (
                          <tr>
                            <td></td>
                            <td colSpan={baseCols - 1 + extraCols} style={{ background: '#fff8e1' }}>
                              {(mv || us).plan.problem ? (
                                <span>{(mv || us).plan.problem}</span>
                              ) : (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                  <button className="btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={() => setTransferFor(item.gcs_id)}
                                    disabled={busy === item.gcs_id || !note.trim()}
                                    title={!note.trim() ? 'Enter the reason at the top first; the transfer uses it' : undefined}>
                                    {(mv || us).plan.button}
                                  </button>
                                  <span>{(mv || us).plan.text}</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {mode && transferFor !== null && (() => {
        const item = stockItems.find((i) => i.gcs_id === transferFor)
        const plan = item ? (mode === 'use' ? usageRow(item) : moveState(item)).plan : null
        if (!plan || plan.problem || !plan.toProject) return null
        const onWorked = () => {
          if (mode === 'use' && plan.continues) setUse(item.gcs_id, { from: plan.destKey, entity: String(plan.toProject.id) })
          if (mode === 'move' && plan.completes) setMoves((prev) => ({ ...prev, [item.gcs_id]: {} }))
        }
        const successText = mode === 'use' ? 'You can record the use now.' : plan.completes ? 'The units are on its shelf now.' : 'You can save the move now.'
        return (
          <UseTransferDialog item={item} part={item.part} toProject={plan.toProject} need={plan.need} senders={plan.senders}
            fromLabel={label(plan.fromKey)} toLabel={label(plan.destKey)} extra={plan.extra}
            title={plan.completes ? `Transfer ${plan.need} to ${shortProjectName(plan.toProject.name)}` : undefined}
            receiverUsesPart={Boolean(item.perProject[plan.toProject.id])} busy={busy === item.gcs_id}
            onConfirm={(sends) => runTransfer(item, plan, sends, successText, onWorked)} onCancel={() => setTransferFor(null)} />
        )
      })()}
    </>
  )
}

export default PhysicalLocationTab
