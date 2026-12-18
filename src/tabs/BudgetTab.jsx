import { Fragment, useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { buildBudgetReport, budgetYears, emptyAmounts, poSpend, remainingOf } from '../budget'
import { buildBudgetWorkbook, readBudgetWorkbook } from '../budgetExcel'
import { downloadCsv } from '../stockUtils'
import { formatAmountWhole, formatDate, formatMoney, poStatusLabel, programLabel, rebillEntityId } from '../utils'

// Budget against spending, per entity: what each budget category was given for the year, what the issued POs
// commit, what has been invoiced (invoices approved for payment) and what is left. The sums are in
// src/budget.js; budgets are edited here by an admin and saved to budget_amounts.

const SUB_COLUMNS = [
  { id: 'budget', label: 'Budget [$]' },
  { id: 'pos', label: 'Issued POs [$]', drill: true },
  { id: 'invoiced', label: 'Actual Invoiced [$]', drill: true },
  { id: 'toBe', label: 'To be invoiced [$]', drill: true },
  { id: 'remaining', label: 'Remaining [$]' },
]

// "1,234", "-1,234", and a dash for nothing (so a page of mostly empty cells stays readable).
const show = (n) => {
  const rounded = Math.round(Number(n) || 0)
  return rounded === 0 ? '–' : formatAmountWhole(rounded)
}

const cellKey = (siteId, categoryId, subId) => `${siteId}:${categoryId}:${subId || 0}`

function valueOf(a, id) {
  return id === 'remaining' ? remainingOf(a) : a[id]
}

function BudgetTab({
  purchaseRequests,
  projects,
  programs = [],
  programSites = [],
  budgetCategories,
  budgetSubcategories,
  budgetAmounts,
  budgetReady,
  canEdit,
  onSaveBudget,
}) {
  // Retired budget types (e.g. the old Regular O&M) are not offered here.
  const budgetPrograms = programs.filter((g) => g.active !== false)
  const defaultProgramId = budgetPrograms[0]?.id ?? null
  const [programId, setProgramId] = useState(defaultProgramId)
  const [year, setYear] = useState(new Date().getFullYear())
  const [view, setView] = useState('detail') // 'detail' | 'summary'
  const [showSubs, setShowSubs] = useState(true)
  const [drill, setDrill] = useState(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({}) // cellKey -> typed text, only for cells the admin touched
  const [extraSiteIds, setExtraSiteIds] = useState([])
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(null)
  const [importNotes, setImportNotes] = useState(null) // { ok, lines }: what the last Excel import read and skipped
  const fileInput = useRef(null)

  // Until add_projects_layer.sql has been run there are no budget types, and every category belongs to one budget.
  const activeProgramId = budgetPrograms.some((g) => g.id === programId) ? programId : defaultProgramId

  const report = useMemo(
    () =>
      buildBudgetReport({
        year,
        programId: activeProgramId,
        purchaseRequests,
        budgetAmounts,
        budgetCategories,
        budgetSubcategories,
        projects,
        programSites,
        extraSiteIds: editing ? extraSiteIds : [],
      }),
    [year, activeProgramId, purchaseRequests, budgetAmounts, budgetCategories, budgetSubcategories, projects, programSites, editing, extraSiteIds]
  )

  const years = useMemo(() => budgetYears(budgetAmounts, purchaseRequests), [budgetAmounts, purchaseRequests])

  const visibleRows = report.rows.filter((r) => showSubs || r.level !== 'sub')
  const blocks = [{ id: 'all', name: 'All entities' }, ...report.sites.map((s) => ({ id: s.id, name: s.name }))]
  const categoryRows = report.rows.filter((r) => r.level === 'category')

  function flash(ok, msg) {
    setStatus({ ok, msg })
    setTimeout(() => setStatus(null), ok ? 3000 : 10000)
  }

  // ---- drill-down: the POs behind a number ----
  const drillRequests = useMemo(() => {
    if (!drill) return []
    const siteIds = drill.siteId === 'all' ? report.sites.map((s) => s.id) : [drill.siteId]
    const seen = new Set()
    const found = []
    for (const id of siteIds) {
      for (const r of report.posFor(id, drill.categoryId, drill.subId)) {
        if (!seen.has(r.id)) {
          seen.add(r.id)
          found.push(r)
        }
      }
    }
    return found.sort((a, b) => String(a.po_number || '').localeCompare(String(b.po_number || '')))
  }, [drill, report])

  // ---- export ----
  function exportCsv() {
    const out = []
    for (const row of visibleRows) {
      for (const s of report.sites) {
        const a = row.cells[s.id]
        if (!a.hasBudget && a.count === 0) continue
        out.push({
          Year: year,
          'Budget Type': programs.find((g) => g.id === activeProgramId)?.name || '',
          Entity: s.name,
          'Budget Category': row.level === 'sub' ? budgetCategories.find((c) => c.id === row.categoryId)?.name || '' : row.label,
          'Sub-category': row.level === 'sub' ? row.label : '',
          Budget: a.hasBudget ? a.budget.toFixed(2) : '',
          'Issued POs': a.pos.toFixed(2),
          'Actual Invoiced': a.invoiced.toFixed(2),
          'To be invoiced': a.toBe.toFixed(2),
          Remaining: remainingOf(a).toFixed(2),
        })
      }
    }
    downloadCsv(`budget-${year}-${new Date().toISOString().slice(0, 10)}.csv`, Papa.unparse(out))
  }

  // ---- editing ----
  const original = (siteId, categoryId, subId) => {
    const row = budgetAmounts.find(
      (b) =>
        b.year === year &&
        b.project_id === siteId &&
        b.category_id === categoryId &&
        (b.subcategory_id || 0) === (subId || 0)
    )
    return row ? String(Number(row.amount)) : ''
  }

  function startEditing() {
    setDraft({})
    setExtraSiteIds([])
    setEditing(true)
    setImportNotes(null)
    setDrill(null)
  }

  const inputValue = (siteId, categoryId, subId) => {
    const k = cellKey(siteId, categoryId, subId)
    return k in draft ? draft[k] : original(siteId, categoryId, subId)
  }

  function setCell(siteId, categoryId, subId, text) {
    setDraft((d) => ({ ...d, [cellKey(siteId, categoryId, subId)]: text }))
  }

  // Fills every empty cell of the shown sites from the same cell last year.
  function copyFromPreviousYear() {
    const previous = budgetAmounts.filter((b) => b.year === year - 1)
    const next = { ...draft }
    const newSites = new Set()
    let filled = 0
    for (const b of previous) {
      if (!budgetCategories.some((c) => c.id === b.category_id && (!activeProgramId || c.program_id === activeProgramId))) continue
      const k = cellKey(b.project_id, b.category_id, b.subcategory_id)
      const has = k in next ? next[k] !== '' : original(b.project_id, b.category_id, b.subcategory_id) !== ''
      if (!has) {
        next[k] = String(Number(b.amount))
        filled += 1
        if (!report.sites.some((s) => s.id === b.project_id)) newSites.add(b.project_id)
      }
    }
    setDraft(next)
    if (newSites.size > 0) setExtraSiteIds((ids) => [...new Set([...ids, ...newSites])])
    flash(true, filled ? `Filled ${filled} empty amount${filled === 1 ? '' : 's'} from ${year - 1}. Press Save to keep them.` : `Nothing to copy from ${year - 1}.`)
  }

  async function save() {
    const entries = []
    for (const [k, text] of Object.entries(draft)) {
      const [siteId, categoryId, subId] = k.split(':').map(Number)
      const trimmed = String(text).trim().replace(/,/g, '')
      if (trimmed === (original(siteId, categoryId, subId) || '')) continue
      if (trimmed !== '' && !Number.isFinite(Number(trimmed))) {
        flash(false, `"${text}" is not an amount.`)
        return
      }
      entries.push({
        projectId: siteId,
        categoryId,
        subcategoryId: subId || null,
        amount: trimmed === '' ? null : Number(trimmed),
      })
    }
    if (entries.length === 0) {
      setEditing(false)
      return
    }
    setSaving(true)
    const result = await onSaveBudget(year, entries)
    setSaving(false)
    if (result.ok) {
      setEditing(false)
      setDraft({})
      setImportNotes(null)
      flash(true, result.message)
    } else {
      flash(false, result.message)
    }
  }

  const siteChoices = projects
    .filter(
      (p) =>
        !report.sites.some((s) => s.id === p.id) &&
        (!activeProgramId || programSites.some((ps) => ps.program_id === activeProgramId && ps.project_id === p.id))
    )
    .sort((a, b) => a.name.localeCompare(b.name))

  if (!budgetReady) {
    return (
      <div className="card">
        <h2>Budget</h2>
        <p className="muted">
          The budget isn't set up yet. An admin needs to run <code>supabase/add_budget_amounts.sql</code> in the Supabase
          SQL editor (after <code>add_projects_layer.sql</code>); it also loads the 2026 budget.
        </p>
      </div>
    )
  }

  const editCategories = report.rows.filter((r) => r.level === 'category' && r.key !== 'none')
  // Retired sub-categories only show while they still hold an amount.
  const subsOf = (categoryId) => budgetSubcategories.filter((s) => s.category_id === categoryId && (s.active !== false || report.sites.some((x) => original(x.id, categoryId, s.id) !== '')))
  // A category left without an amount of its own is budgeted as its sub-categories added up; show that as a hint.
  const subTotalHint = (siteId, categoryId) => {
    let total = 0
    let any = false
    for (const sc of subsOf(categoryId)) {
      const text = String(inputValue(siteId, categoryId, sc.id)).trim().replace(/,/g, '')
      if (text !== '' && Number.isFinite(Number(text))) {
        total += Number(text)
        any = true
      }
    }
    return any ? String(Math.round(total * 100) / 100) : ''
  }

  // ---- Excel template and import ----
  // The template is the edit grid for every entity of this budget type, with the saved amounts filled in; the import
  // reads such a file into the grid (nothing is saved until Save budget), so it can be checked first.
  const typeEntities = projects
    .filter((p) => !activeProgramId || programSites.some((ps) => ps.program_id === activeProgramId && ps.project_id === p.id))
    .sort((a, b) => a.name.localeCompare(b.name))
  const activeProgramName = programs.find((g) => g.id === activeProgramId)?.name || ''
  const excelCategories = () =>
    editCategories.map((row) => ({
      categoryId: row.categoryId,
      label: row.label,
      subs: subsOf(row.categoryId).map((sc) => ({ id: sc.id, name: sc.name })),
    }))

  function downloadTemplate() {
    const wb = buildBudgetWorkbook({
      year,
      programName: activeProgramName,
      entities: typeEntities,
      categories: excelCategories(),
      amountOf: (siteId, categoryId, subId) => {
        const text = original(siteId, categoryId, subId)
        return text === '' ? null : Number(text)
      },
    })
    const slug = activeProgramName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
    XLSX.writeFile(wb, `budget-${year}${slug ? '-' + slug : ''}-template.xlsx`)
  }

  async function importExcel(file) {
    if (!file) return
    let result
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      result = readBudgetWorkbook(wb, { year, programName: activeProgramName, entities: typeEntities, categories: excelCategories() })
    } catch (err) {
      console.error(err)
      result = { ok: false, error: 'That file could not be read as an Excel workbook.' }
    }
    if (!result.ok) {
      setImportNotes({ ok: false, lines: [result.error] })
      return
    }
    const next = { ...draft }
    const newSites = new Set()
    let changed = 0
    for (const c of result.cells) {
      const k = cellKey(c.entityId, c.categoryId, c.subId)
      if (String(c.value) !== String(inputValue(c.entityId, c.categoryId, c.subId)).trim().replace(/,/g, '')) changed += 1
      next[k] = String(c.value)
      if (!report.sites.some((x) => x.id === c.entityId)) newSites.add(c.entityId)
    }
    setDraft(next)
    if (newSites.size > 0) setExtraSiteIds((ids) => [...new Set([...ids, ...newSites])])
    const list = (items) => items.slice(0, 8).join('; ') + (items.length > 8 ? `; and ${items.length - 8} more` : '')
    const lines = [
      result.cells.length === 0
        ? 'The file has no amounts to import.'
        : `Read ${result.cells.length} amount${result.cells.length === 1 ? '' : 's'} from the file; ${changed} differ from what was on screen. Check them below, then press Save budget to keep them.`,
    ]
    if (result.skippedEntities.length) lines.push(`Skipped columns that are not an entity of this budget type: ${list(result.skippedEntities)}.`)
    if (result.badRows.length) lines.push(`Skipped rows that match no category or sub-category: ${list(result.badRows)}.`)
    if (result.badCells.length) lines.push(`Skipped cells that are not a number: ${list(result.badCells)}.`)
    setImportNotes({ ok: result.cells.length > 0, lines })
  }

  return (
    <div className="card budget-card">
      <div className="card-header">
        <h2>Budget</h2>
        <div className="budget-controls">
          {budgetPrograms.length > 0 && (
            <label>
              Budget Type{' '}
              <select value={activeProgramId ?? ''} disabled={editing} onChange={(e) => { setProgramId(Number(e.target.value)); setDrill(null) }}>
                {budgetPrograms.map((g) => (
                  <option key={g.id} value={g.id}>{programLabel(g)}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Year{' '}
            <select value={year} disabled={editing} onChange={(e) => { setYear(Number(e.target.value)); setDrill(null) }}>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
          {!editing && (
            <>
              <span className="budget-view-switch">
                <button className={'sub-tab-btn' + (view === 'detail' ? ' active' : '')} onClick={() => setView('detail')}>By entity</button>
                <button className={'sub-tab-btn' + (view === 'summary' ? ' active' : '')} onClick={() => { setView('summary'); setDrill(null) }}>Remaining summary</button>
              </span>
              {view === 'detail' && (
                <label>
                  <input type="checkbox" checked={showSubs} onChange={(e) => setShowSubs(e.target.checked)} /> Show sub-category lines
                </label>
              )}
              <button className="btn-secondary" onClick={exportCsv} disabled={report.sites.length === 0}>Export CSV</button>
              {canEdit && <button className="btn-primary" onClick={startEditing}>Edit budget</button>}
            </>
          )}
        </div>
      </div>

      {status && <div className={'status ' + (status.ok ? 'ok' : 'err')}>{status.msg}</div>}

      {editing ? (
        <>
          <p className="muted budget-note">
            Editing the {year} budget{activeProgramId ? ` for ${programs.find((g) => g.id === activeProgramId)?.name}` : ''}. Leave an
            amount empty for "not budgeted". An entity's column disappears again if all its amounts are emptied.
          </p>
          <div className="edit-toolbar">
            <button className="btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save budget'}</button>
            <button className="btn-secondary" onClick={() => { setEditing(false); setDraft({}); setImportNotes(null) }} disabled={saving}>Cancel</button>
            <button className="btn-secondary" onClick={copyFromPreviousYear} disabled={saving}>Fill empty amounts from {year - 1}</button>
            <button className="btn-secondary" onClick={downloadTemplate} disabled={saving} title="An Excel file with every entity and category of this budget type and its saved amounts, for accounting to fill in">
              Download Excel template
            </button>
            <button className="btn-secondary" onClick={() => fileInput.current?.click()} disabled={saving} title="Read amounts from a filled-in template; they are checked here before anything is saved">
              Import from Excel
            </button>
            <input ref={fileInput} type="file" accept=".xlsx,.xls" hidden onChange={(e) => { importExcel(e.target.files?.[0]); e.target.value = '' }} />
            {siteChoices.length > 0 && (
              <select
                value=""
                onChange={(e) => e.target.value && setExtraSiteIds((ids) => [...ids, Number(e.target.value)])}
                aria-label="Add an entity to this budget"
              >
                <option value="">Add an entity…</option>
                {siteChoices.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
          </div>
          {importNotes && (
            <div className={'status ' + (importNotes.ok ? 'ok' : 'err')} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                {importNotes.lines.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
              <button className="btn-secondary" onClick={() => setImportNotes(null)}>Dismiss</button>
            </div>
          )}
          <div className="budget-scroll">
            <table className="budget-table budget-edit">
              <thead>
                <tr>
                  <th className="budget-cat-col">Budget Category</th>
                  {report.sites.map((s) => (
                    <th key={s.id}>{s.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {editCategories.map((row) => (
                  <Fragment key={row.key}>
                    <tr className="budget-row-category">
                      <th className="budget-cat-col">{row.label}</th>
                      {report.sites.map((s) => (
                        <td key={s.id}>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={inputValue(s.id, row.categoryId, 0)}
                            placeholder={subTotalHint(s.id, row.categoryId)}
                            title="Leave empty to use the sub-category amounts below added up"
                            onChange={(e) => setCell(s.id, row.categoryId, 0, e.target.value)}
                            aria-label={`${row.label} budget for ${s.name}`}
                          />
                        </td>
                      ))}
                    </tr>
                    {subsOf(row.categoryId).map((sc) => (
                      <tr key={sc.id} className="budget-row-sub">
                        <td className="budget-cat-col">{sc.name}</td>
                        {report.sites.map((s) => (
                          <td key={s.id}>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={inputValue(s.id, row.categoryId, sc.id)}
                              onChange={(e) => setCell(s.id, row.categoryId, sc.id, e.target.value)}
                              aria-label={`${sc.name} budget for ${s.name}`}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : report.sites.length === 0 ? (
        <p className="empty">
          No budget has been entered for {year}{activeProgramId ? ` in ${programs.find((g) => g.id === activeProgramId)?.name}` : ''}.
          {canEdit ? ' Press Edit budget to add one.' : ''}
        </p>
      ) : view === 'detail' ? (
        <div className="budget-scroll">
          <table className="budget-table">
            <thead>
              <tr>
                <th rowSpan={2} className="budget-cat-col budget-corner">Budget Category</th>
                {blocks.map((b) => (
                  <th key={b.id} colSpan={SUB_COLUMNS.length} className="budget-site-head">{b.name}</th>
                ))}
              </tr>
              <tr>
                {blocks.map((b) =>
                  SUB_COLUMNS.map((c) => (
                    <th key={`${b.id}-${c.id}`} className={'budget-col-head' + (c.id === 'remaining' ? ' budget-remaining-head' : '')}>{c.label}</th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              <tr className="budget-row-total">
                <th className="budget-cat-col">TOTAL</th>
                {blocks.map((b) =>
                  SUB_COLUMNS.map((c) => {
                    const v = valueOf(report.totals[b.id] || emptyAmounts(), c.id)
                    return (
                      <td key={`${b.id}-${c.id}`} className={'num' + (c.id === 'remaining' ? ' budget-remaining' : '') + (c.id === 'remaining' && Math.round(v) < 0 ? ' budget-neg' : '')}>
                        {show(v)}
                      </td>
                    )
                  })
                )}
              </tr>
              {visibleRows.map((row) => (
                <tr key={row.key} className={row.level === 'sub' ? 'budget-row-sub' : 'budget-row-category'}>
                  <th className="budget-cat-col">{row.label}</th>
                  {blocks.map((b) => {
                    const a = b.id === 'all' ? row.total : row.cells[b.id]
                    return SUB_COLUMNS.map((c) => {
                      const v = valueOf(a, c.id)
                      // A sub-category line is a breakdown of its category's budget: with no amount of its own it has no "remaining".
                      const noRemaining = c.id === 'remaining' && row.level === 'sub' && !a.hasBudget
                      const canDrill = c.drill && a.count > 0
                      const cls =
                        'num' +
                        (c.id === 'remaining' ? ' budget-remaining' : '') +
                        (c.id === 'remaining' && !noRemaining && Math.round(v) < 0 ? ' budget-neg' : '') +
                        (canDrill ? ' budget-drill' : '')
                      return (
                        <td
                          key={`${b.id}-${c.id}`}
                          className={cls}
                          title={canDrill ? `Show the ${a.count} PO${a.count === 1 ? '' : 's'} behind this` : undefined}
                          onClick={canDrill ? () => setDrill({ siteId: b.id, siteName: b.name, categoryId: row.categoryId, subId: row.subId, label: row.label, column: c.label }) : undefined}
                        >
                          {noRemaining ? '–' : show(v)}
                        </td>
                      )
                    })
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="budget-scroll">
          <table className="budget-table budget-summary">
            <thead>
              <tr>
                <th className="budget-cat-col budget-corner">Remaining funds</th>
                {categoryRows.map((r) => (
                  <th key={r.key} className="budget-col-head">{r.label}</th>
                ))}
                <th className="budget-col-head">Total</th>
              </tr>
            </thead>
            <tbody>
              {[...report.sites.map((s) => ({ id: s.id, name: s.name })), { id: 'all', name: 'All entities' }].map((b) => (
                <tr key={b.id} className={b.id === 'all' ? 'budget-row-total' : ''}>
                  <th className="budget-cat-col">{b.name}</th>
                  {[...categoryRows.map((r) => (b.id === 'all' ? r.total : r.cells[b.id])), report.totals[b.id]].map((a, i) => {
                    const remaining = remainingOf(a)
                    const spent = a.invoiced + a.toBe
                    const none = !a.hasBudget && spent === 0
                    return (
                      <td key={i} className={'num' + (!none && Math.round(remaining) < 0 ? ' budget-neg' : '')} title={a.hasBudget ? `Budget ${formatMoney(a.budget)}, committed ${formatMoney(spent)}` : undefined}>
                        {none ? '–' : show(remaining)}
                        {a.budget > 0 && spent > 0 && <div className="budget-pct">{Math.round((spent / a.budget) * 100)}% used</div>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!editing && drill && (
        <div className="budget-drill-panel">
          <div className="budget-drill-head">
            <strong>
              {drill.column.replace(' [$]', '')}: {drill.siteName} — {drill.label}
            </strong>
            <button className="btn-secondary" onClick={() => setDrill(null)}>Close</button>
          </div>
          <table className="budget-table budget-drill-table">
            <thead>
              <tr>
                <th>PO</th>
                <th>Vendor</th>
                <th>Status</th>
                <th>Issued</th>
                <th>Issued PO [$]</th>
                <th>Invoiced [$]</th>
                <th>To be invoiced [$]</th>
              </tr>
            </thead>
            <tbody>
              {drillRequests.map((r) => {
                const s = poSpend(r)
                return (
                  <tr key={r.id}>
                    <td>
                      {r.po_number || `#${r.id}`}
                      {rebillEntityId(r) && (
                        <span className="sub" title="A chargeable PO, counted against the entity it is re-billed to">
                          {' '}(re-billed from {r.projects?.name || 'another entity'})
                        </span>
                      )}
                    </td>
                    <td>{r.vendors?.name || ''}</td>
                    <td>{poStatusLabel(r.status)}</td>
                    <td>{r.issued_at ? formatDate(r.issued_at) : ''}</td>
                    <td className="num">{show(s.committed / 100)}</td>
                    <td className="num">{show(s.invoiced / 100)}</td>
                    <td className="num">{show(s.toBe / 100)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {!editing && report.unbudgeted.length > 0 && (
        <p className="muted budget-note">
          Not in the table, because the entity has no {year} budget:{' '}
          {report.unbudgeted
            .map((u) => `${u.name} — ${formatMoney(u.pos)} on ${u.count} PO${u.count === 1 ? '' : 's'}`)
            .join('; ')}
          .
        </p>
      )}
      {!editing && report.nonCadCount > 0 && (
        <p className="muted budget-note">
          {report.nonCadCount} PO{report.nonCadCount === 1 ? ' is' : 's are'} not in CAD and counted at face value (there is no
          exchange rate in the system).
        </p>
      )}
      {!editing && report.sites.length > 0 && (
        <p className="muted budget-note">
          Issued POs: issued and closed POs, in the year they were issued (a Not to Exceed PO counts at its cap). Actual
          invoiced: invoices approved for payment, paid ones included. To be invoiced: what an issued PO has yet to bill
          (nothing once it is closed). Remaining = budget − actual invoiced − to be invoiced.
        </p>
      )}
    </div>
  )
}

export default BudgetTab
