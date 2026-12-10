// Shared helpers for the Ownership and Physical Location tabs.
//
// A "location key" names one physical place: 'storage' (shown as Oshawa), 'barn', 'office', 'nrg', or 'site:<entity id>'
// (the entity's own on-site shelf). It's what the location dropdowns hold.
import { shortProjectName } from './utils'
import { supabase } from './supabaseClient'

// PostgREST returns at most 1,000 rows per request, silently. Read a table in pages so a
// list that grows past that is never cut off. `build` makes a fresh query each call;
// order by a unique key so pages don't overlap.
export async function fetchAllRows(build, pageSize = 1000) {
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1)
    if (error) return { data: null, error }
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return { data: rows, error: null }
  }
}

export const STORAGE = 'storage'
export const BARN = 'barn'
export const OFFICE = 'office'
export const NRG = 'nrg'

// The yellow behind units that are on an issued PO but not received yet (Ownership and Physical Location).
export const INCOMING_BG = '#fff3a8'

// An entity that keeps no parts on a site of its own (projects.has_site_stock = false: FLOPS, Firelight).
// Before add_office_location.sql is run the column is missing, and every entity counts as having one.
export const hasSiteStock = (project) => project?.has_site_stock !== false
export const siteKey = (projectId) => `site:${projectId}`

export function parseLocKey(key) {
  if (key === STORAGE || key === BARN || key === OFFICE || key === NRG) return { location: key, projectId: null }
  const m = /^site:(\d+)$/.exec(key || '')
  return m ? { location: 'site', projectId: Number(m[1]) } : { location: null, projectId: null }
}

export function locKeyOf(location, projectId) {
  return location === 'site' ? siteKey(projectId) : location
}

export function locLabel(key, projects) {
  if (key === STORAGE) return 'Oshawa'
  if (key === BARN) return 'Barn'
  if (key === OFFICE) return 'Office'
  if (key === NRG) return 'NRG'
  const { projectId } = parseLocKey(key)
  const p = (projects || []).find((x) => x.id === projectId)
  return p ? `${shortProjectName(p.name)} (on site)` : 'Unknown place'
}

// How many of a part sit in one place (a location key).
export function qtyAt(item, key) {
  if (!item?.loc) return 0
  if (key === STORAGE) return item.loc.storage || 0
  if (key === BARN) return item.loc.barn || 0
  if (key === OFFICE) return item.loc.office || 0
  if (key === NRG) return item.loc.nrg || 0
  const { projectId } = parseLocKey(key)
  return item.loc.site?.[projectId] || 0
}

export const ownedBy = (item, projectId) => item?.perProject?.[projectId]?.onHand ?? 0

// Units an entity owns that are NOT on its own site (so they're in Oshawa, the Barn, the Office or NRG).
export const offSiteUnits = (item, projectId) => Math.max(0, ownedBy(item, projectId) - (item?.loc?.site?.[projectId] || 0))

export const totalOwned = (item) => Object.values(item?.perProject || {}).reduce((s, p) => s + (p.onHand || 0), 0)

// How many units an entity can actually use / hand over from one place, by the same rule the database applies:
// from its own on-site shelf, what it owns there; from Oshawa, the Barn, the Office or NRG, what it owns that is not
// on its own site, and no more than the place holds. (The database can't tell which shared place an entity's
// off-site units are in, so this is the same check it makes.) Another entity's on-site shelf is never usable.
export function usableAt(item, projectId, key) {
  const { location, projectId: shelfOf } = parseLocKey(key)
  if (location === 'site') return shelfOf === projectId ? Math.min(ownedBy(item, projectId), qtyAt(item, key)) : 0
  return Math.min(offSiteUnits(item, projectId), qtyAt(item, key))
}

// Make an entity "use" a part by adding it to its Required Inventory (no target stock), which the stock functions
// insist on before they give it units. Returns an error, or null (already there counts as done).
export async function addToRequiredInventory(projectId, gcsId) {
  const { error } = await supabase.from('project_parts').insert({ project_id: projectId, part_gcs_id: gcsId })
  return error && error.code !== '23505' ? error : null
}

// Every place, in display order: Oshawa, Barn, Office, NRG, then the site of each entity that has one.
export function allLocationKeys(projects) {
  return [STORAGE, BARN, OFFICE, NRG, ...(projects || []).filter(hasSiteStock).map((p) => siteKey(p.id))]
}

// The database's messages are already written to be read; just tidy a missing-function case.
export function rpcErrorText(error, fallback) {
  const msg = error?.message || ''
  if (/Could not find the function|schema cache|does not exist/i.test(msg)) {
    return 'The database is missing the ownership/location functions. Run supabase/ownership_location_01_schema.sql in the Inventory project\'s SQL editor first.'
  }
  return msg || fallback
}

export function downloadCsv(filename, csvText) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
