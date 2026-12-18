// Budget <-> Excel. The Budget tab's "Edit budget" grid (an entity per column, a budget category / sub-category per
// row) as a workbook accounting can fill in, and the reverse: reading such a workbook into amounts the tab then
// puts in its edit grid for review. Nothing here touches the database; saving stays the tab's own Save button.
//
// Workbook layout:
//   sheet "Budget"  row 1: Budget Category | Sub-category | <entity name> | <entity name> ...
//                   then one row per category (sub-category blank) and one per sub-category (category name repeated,
//                   so the rows survive sorting and filtering). Cells hold the amounts already saved, empty = not budgeted.
//   sheet "Info"    Budget Type, Year (checked on import) and how to fill it in.
//
// Matching is by name (case, spacing and punctuation ignored), not by position, so rows and columns may be reordered.
// An empty cell in the file leaves the amount alone (like the other imports); clear an amount in the grid instead.
import * as XLSX from 'xlsx'

export const normName = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const CATEGORY_COL = 0
const SUB_COL = 1
const FIRST_ENTITY_COL = 2

// entities:   [{ id, name }]
// categories: [{ categoryId, label, subs: [{ id, name }] }]
// amountOf(entityId, categoryId, subId) -> the saved amount as a number, or null when none
export function buildBudgetWorkbook({ year, programName, entities, categories, amountOf }) {
  const rows = [['Budget Category', 'Sub-category', ...entities.map((e) => e.name)]]
  for (const cat of categories) {
    rows.push([cat.label, '', ...entities.map((e) => amountOf(e.id, cat.categoryId, 0))])
    for (const sub of cat.subs) {
      rows.push([cat.label, sub.name, ...entities.map((e) => amountOf(e.id, cat.categoryId, sub.id))])
    }
  }
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [
    { wch: 36 },
    { wch: 36 },
    ...entities.map((e) => ({ wch: Math.max(14, Math.min(30, e.name.length + 2)) })),
  ]
  for (let r = 1; r < rows.length; r++) {
    for (let c = FIRST_ENTITY_COL; c < rows[r].length; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })]
      if (cell) cell.z = '#,##0.00'
    }
  }
  const info = XLSX.utils.aoa_to_sheet([
    ['Budget Type', programName || ''],
    ['Year', year],
    [],
    ['How to fill this in'],
    ['Type each amount in the entity column, on the category or sub-category row it belongs to (sheet "Budget").'],
    ['Leave a cell empty to leave that amount as it is. A category row left empty is budgeted as its sub-category rows added up.'],
    ['Do not rename the entities in row 1 or the categories in columns A and B: the import matches on those names. Rows and columns can be reordered.'],
    ['When finished, send the file back. It is imported on the Budget tab under Edit budget > Import from Excel, then checked on screen and saved.'],
  ])
  info['!cols'] = [{ wch: 20 }, { wch: 40 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Budget')
  XLSX.utils.book_append_sheet(wb, info, 'Info')
  return wb
}

// Reads a workbook like the one above.
//   { ok: false, error }                          -> nothing to use (wrong year / budget type, no entity columns ...)
//   { ok: true, cells, skippedEntities, badRows, badCells }
//     cells: [{ entityId, categoryId, subId (0 = the category's own amount), value }] for every filled cell
export function readBudgetWorkbook(wb, { year, programName, entities, categories }) {
  const sheet = wb.Sheets['Budget'] || wb.Sheets[wb.SheetNames[0]]
  if (!sheet) return { ok: false, error: 'The file has no sheets.' }

  // A file made by the template says which year and budget type it is for; refuse a mismatch.
  if (wb.Sheets['Info']) {
    const info = XLSX.utils.sheet_to_json(wb.Sheets['Info'], { header: 1, defval: '' })
    const valueOf = (label) => (info.find((r) => normName(r[0]) === normName(label)) || [])[1]
    const fileYear = Number(valueOf('Year'))
    if (fileYear && fileYear !== year) {
      return { ok: false, error: `This file is for ${fileYear}, but you are editing ${year}. Cancel, pick ${fileYear} in the Year box, press Edit budget and import again.` }
    }
    const fileType = String(valueOf('Budget Type') ?? '').trim()
    if (fileType && programName && normName(fileType) !== normName(programName)) {
      return { ok: false, error: `This file is for the budget type "${fileType}", but you are editing "${programName}". Cancel, pick "${fileType}" in the Budget Type box, press Edit budget and import again.` }
    }
  }

  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false })
  const head = grid[0] || []
  const entityCols = []
  const skippedEntities = []
  head.forEach((h, col) => {
    if (col < FIRST_ENTITY_COL || String(h).trim() === '') return
    const entity = entities.find((e) => normName(e.name) === normName(h))
    if (entity) entityCols.push({ col, entity })
    else skippedEntities.push(String(h).trim())
  })
  if (entityCols.length === 0) {
    return { ok: false, error: 'No column heading in row 1 matches an entity of this budget type. Use the template from "Download Excel template".' }
  }

  const cells = []
  const badRows = []
  const badCells = []
  for (let r = 1; r < grid.length; r++) {
    const line = grid[r]
    const catName = String(line[CATEGORY_COL] ?? '').trim()
    const subName = String(line[SUB_COL] ?? '').trim()
    if (!catName && !subName) continue
    const cat = categories.find((c) => normName(c.label) === normName(catName))
    if (!cat) {
      badRows.push(catName || subName)
      continue
    }
    let subId = 0
    if (subName) {
      const sub = cat.subs.find((s) => normName(s.name) === normName(subName))
      if (!sub) {
        badRows.push(`${catName} / ${subName}`)
        continue
      }
      subId = sub.id
    }
    for (const { col, entity } of entityCols) {
      const raw = line[col]
      if (raw === '' || raw === null || raw === undefined) continue
      const value = typeof raw === 'number' ? raw : Number(String(raw).replace(/[$,\s]/g, ''))
      if (!Number.isFinite(value)) {
        badCells.push(`${entity.name}, ${subName ? `${catName} / ${subName}` : catName}: "${raw}"`)
        continue
      }
      cells.push({ entityId: entity.id, categoryId: cat.categoryId, subId, value: Math.round(value * 100) / 100 })
    }
  }
  return { ok: true, cells, skippedEntities, badRows, badCells }
}
