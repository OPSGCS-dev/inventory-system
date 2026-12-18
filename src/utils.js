import { vendorAddressText } from './vendorFields.js'

// The sandbox deployment sets VITE_TICKETING_URL so its links don't open the live ticket system.
export const TICKETING_URL = (import.meta.env.VITE_TICKETING_URL || 'https://ticket-system-gcs14.vercel.app').replace(/\/+$/, '')

// Inventory journal History tab -- one label per distinct action that can
// write a journal entry, so the Type column actually reflects what happened
// instead of collapsing everything down to "Adjustment".
export const JOURNAL_ENTRY_TYPE_LABELS = {
  adjustment: 'Adjustment',
  location_adjustment: 'Location Adjustment',
  use: 'Part Use',
  transfer: 'Transfer',
  count: 'Inventory Count',
  po_received: 'PO Received',
  location_move: 'Location Move',
  opening: 'Opening Balance',
}

export function journalEntryTypeLabel(entryType) {
  return JOURNAL_ENTRY_TYPE_LABELS[entryType] || 'Adjustment'
}

// The Suggestions form's "which page" choice for the tab a person was on.
export function suggestionPageFor(tab) {
  switch (tab) {
    case 'master':
      return 'Master List'
    case 'projects':
      return 'Required Inventory'
    case 'ownership':
    case 'location':
    case 'stockHistory':
      return 'Inventory On Hand'
    case 'po':
      return 'Purchase Orders'
    case 'poHistory':
      return 'PO History'
    case 'audit':
      return 'Audit'
    case 'ledger':
      return 'PO Ledger'
    case 'users':
      return 'Admin'
    default:
      return ''
  }
}

// A part description is up to three lines (what it is / model and rating / other details). For a single-line
// place (a search result, a PO line label) the lines are joined with a dash.
export function descriptionOneLine(description) {
  return String(description ?? '')
    .split(/\s*\n\s*/)
    .filter(Boolean)
    .join(' — ')
}

// A part needs some text in its gcs_part_id column (it can't be empty in the database) even though the Master List
// no longer shows or asks for it: a new part gets its manufacturer part number, or failing that its description.
export function derivePartLabel(manufacturerPartNumber, description) {
  return (manufacturerPartNumber || '').trim() || (description || '').trim() || 'New part'
}

export const emptyFilters = {
  gcs_id: '',
  gcs_part_id: '',
  manufacturer_part_number: '',
  manufacturer: '',
  spare_category: '',
  used_by: '',
  description: '',
}

export const blankDraftRow = () => ({
  _existing: false,
  _tempId: crypto.randomUUID(),
  gcs_part_id: '',
  manufacturer_part_number: '',
  manufacturer: '',
  spare_category: '',
  description: '',
  last_cost: '250',
})

export function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

export function shortProjectName(name) {
  return (name || '').replace(/^SunE\s+/, '').replace(/\s+LP$/, '')
}

export function truncate(str, maxLen) {
  if (!str) return str
  return str.length > maxLen ? str.slice(0, maxLen - 1).trimEnd() + '…' : str
}

// Unshared requirements each need their own dedicated unit, so they add up.
// Shared requirements can all be met by the same pooled unit, so only the
// largest one adds to the total (a part is still needed somewhere even if
// every project that wants it is happy to share).
export function computeTargetSum(values) {
  const unsharedSum = values.reduce((sum, p) => sum + (!p.shared ? p.target ?? 0 : 0), 0)
  const sharedMax = values.reduce((max, p) => (p.shared ? Math.max(max, p.target ?? 0) : max), 0)
  return unsharedSum + sharedMax
}

export function normalizeHeader(h) {
  return (h || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

// --- Purchase Orders ---

export const PO_STATUS_ORDER = ['draft', 'submitted', 'approved', 'issued', 'closed', 'rejected', 'voided']

export const PO_STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Requested',
  approved: 'Approved',
  issued: 'PO Issued',
  closed: 'Closed',
  rejected: 'Rejected',
  voided: 'Voided',
}

export function poStatusLabel(status) {
  return PO_STATUS_LABELS[status] || status
}

export const WORK_STATUS_LABELS = {
  not_started: 'Not Started',
  partial: 'Partially Complete',
  complete: 'Complete',
  not_ordered: 'Not Ordered',
  ordered: 'Ordered',
  partially_received: 'Partially Received',
  received: 'Received',
  prepaid: 'Pre-paid',
}

// Purchase POs track ordering/receiving a physical part; Service (and Not to
// Exceed) POs track doing the work -- different vocabulary, same column and
// same "PO Status" label, so a Purchase PO never offers "Complete" and a
// Service PO never offers "Ordered".
export const PARTS_STATUS_OPTIONS = ['not_ordered', 'ordered', 'partially_received', 'received']
export const SERVICE_STATUS_OPTIONS = ['not_started', 'partial', 'complete']

// 'Pre-paid' is a parts status of its own, only on a PO marked pre-paid: the vendor
// was paid up front, so it stands in for "Received" when closing the PO.
export function partsStatusOptions(request) {
  return isPrepaid(request) ? [...PARTS_STATUS_OPTIONS, 'prepaid'] : PARTS_STATUS_OPTIONS
}

// What the parts status should become when a PO is marked pre-paid (or taken off it): a PO
// marked pre-paid shows 'Pre-paid' unless its parts were already received, and goes back to
// 'Not Ordered' if un-marked while still on 'Pre-paid'. {} = leave it alone.
export function partsStatusForPrepaid(currentStatus, prepaid) {
  if (prepaid) return currentStatus === 'received' ? {} : { parts_status: 'prepaid' }
  return currentStatus === 'prepaid' ? { parts_status: 'not_ordered' } : {}
}

export function statusOptions(values) {
  return values.map((value) => ({ value, label: WORK_STATUS_LABELS[value] }))
}

export function workStatusLabel(workStatus) {
  return WORK_STATUS_LABELS[workStatus] || workStatus
}

export const PAYMENT_STATUS_LABELS = {
  unpaid: 'Unpaid',
  partial: 'Partially Paid',
  paid: 'Paid',
}

export function paymentStatusLabel(paymentStatus) {
  return PAYMENT_STATUS_LABELS[paymentStatus] || paymentStatus
}

// A PO can hold part lines, service lines, or both, and tracks each kind on
// its own: parts are ordered and received, services are started and completed.
// A marker only applies when the PO actually has lines of that kind.
export function linesHaveParts(lines) {
  return (lines || []).some((l) => l.line_type === 'part')
}

export function linesHaveServices(lines) {
  return (lines || []).some((l) => l.line_type === 'service')
}

export function poHasParts(request) {
  return linesHaveParts(request?.purchase_request_lines)
}

export function poHasServices(request) {
  return linesHaveServices(request?.purchase_request_lines)
}

export function partsStatus(request) {
  return request?.parts_status || 'not_ordered'
}

export function serviceStatus(request) {
  return request?.service_status || 'not_started'
}

// The status marker(s) that apply to this PO, in display order. One entry for a
// parts-only or service-only PO, two for a mixed one, none while it has no lines.
export function workStatusEntries(request) {
  const entries = []
  if (poHasParts(request)) entries.push({ kind: 'parts', label: 'Parts', status: partsStatus(request) })
  if (poHasServices(request)) entries.push({ kind: 'service', label: 'Service', status: serviceStatus(request) })
  return entries
}

// Every kind of work on the PO is at its "done" end: all parts received (or the PO is
// pre-paid) and all services complete. Closing a PO, the progress stepper and "what's
// next" all go through this.
// A pre-paid PO's parts can stand in for "Received" when closing -- unless some of them are spares for the
// inventory: those only reach the stock count when the parts are marked Received, so they have to be.
export function hasSparePartLines(request) {
  return (request?.purchase_request_lines || []).some(lineCountsInStock)
}

export function isWorkFullyDone(request) {
  const entries = workStatusEntries(request)
  if (entries.length === 0) return false
  return entries.every((e) => {
    if (e.kind === 'parts') return e.status === 'received' || (e.status === 'prepaid' && isPrepaid(request) && !hasSparePartLines(request))
    return e.status === 'complete'
  })
}

export function computePaymentStatus(request) {
  return request?.payment_status || 'unpaid'
}

// Payment Status can only be set to 'paid' once every invoice actually on
// file is marked paid -- otherwise the label would claim something the
// Receipts & Invoices table doesn't back up. Requires at least one invoice,
// same reasoning as allInvoicesFullyResolved below.
export function canMarkPaymentPaid(request) {
  const invoices = request?.invoices || []
  return invoices.length > 0 && invoices.every((inv) => inv.paid)
}

// A parts PO the vendor is paid for up front. There is no receipt for its
// invoices to be matched to, so they skip that step: they go to Invoice
// Approval as soon as they're uploaded. Only means anything on a PO with parts.
export function isPrepaid(request) {
  return poHasParts(request) && Boolean(request?.prepaid)
}

// Who can mark an already-issued PO pre-paid (or take it off): accounting adding
// the invoices, or an admin. It is normally chosen on the request itself.
export function canSetPrepaid(user, request) {
  return request?.status === 'issued' && poHasParts(request) && (isAdmin(user) || canMatchInvoices(user, request))
}

// Every receipt has been matched to an invoice, every invoice has been
// matched to a receipt, and every invoice has been approved and paid -- i.e.
// nothing is left dangling. Requires at least one of each so an empty PO
// can't be closed with nothing on file. A pre-paid PO has no receipts to
// match, so there it's just every invoice approved and paid (and at least one).
export function allInvoicesFullyResolved(request) {
  const invoices = request?.invoices || []
  const receipts = request?.receipts || []
  if (isPrepaid(request)) return invoices.length > 0 && invoices.every((inv) => inv.approved && inv.paid)
  if (invoices.length === 0 || receipts.length === 0) return false
  const matchedReceiptIds = new Set(invoices.filter((inv) => inv.matched_receipt_id).map((inv) => inv.matched_receipt_id))
  const allReceiptsMatched = receipts.every((r) => matchedReceiptIds.has(r.id))
  const allInvoicesResolved = invoices.every((inv) => inv.matched_receipt_id && inv.approved && inv.paid)
  return allReceiptsMatched && allInvoicesResolved
}

// The original requester (or, for a service PO, the PO's own vendor-user)
// does the final close once Work Status and Payment Status are both
// manually confirmed AND the underlying receipts/invoices records back that
// up (every one matched, approved, and paid) -- the manual labels alone
// aren't enough, since someone could otherwise close a PO still marked
// Unpaid.
export function canClosePo(user, request) {
  return (
    canConfirmReceipt(user, request) &&
    request?.status === 'issued' &&
    isWorkFullyDone(request) &&
    computePaymentStatus(request) === 'paid' &&
    allInvoicesFullyResolved(request)
  )
}

// Purely a display concept -- 'issued' expands into two extra stepper/badge
// stages driven by the manual Work Status / Payment Status dropdowns, since
// there's no real status value for "issued but nothing done yet" vs. "issued
// and fully done, just not closed." The real `status` column never holds
// 'in_progress' or 'paid'.
export const PO_PROGRESS_STAGES = ['submitted', 'approved', 'issued', 'in_progress', 'paid', 'closed']

export const PO_PROGRESS_STAGE_LABELS = {
  submitted: 'Requested',
  approved: 'Approved',
  issued: 'PO Issued',
  in_progress: 'In Progress',
  paid: 'Paid',
  closed: 'Closed',
}

// The one word the PO list shows for where a PO is: Draft, Requested, Approved, PO Issued, In Progress,
// Paid, Closed, or Rejected / Voided.
export function poStatusText(request) {
  const status = request?.status
  if (!status) return ''
  if (status === 'draft' || status === 'voided' || status === 'rejected') return poStatusLabel(status)
  return PO_PROGRESS_STAGE_LABELS[computePoProgressStage(request)] || poStatusLabel(status)
}

export function computePoProgressStage(request) {
  if (request?.status !== 'issued') return request?.status
  const workDone = isWorkFullyDone(request)
  const paid = computePaymentStatus(request) === 'paid'
  return workDone && paid ? 'paid' : 'in_progress'
}

// Not to Exceed is a checkbox that only means anything while the PO has
// service lines; this guards against a stale flag left on a request whose
// services were removed.
export function isNotToExceed(request) {
  return poHasServices(request) && Boolean(request?.not_to_exceed)
}

// How what's been invoiced compares with the PO: the PO's grand total, or --
// for a Not to Exceed PO with a cap set -- the cap. Null until there is an
// invoice. state is 'over' | 'under' | 'equal' (to the cent).
export function compareInvoicesToPo(request) {
  const invoices = request?.invoices || []
  if (invoices.length === 0) return null
  const cents = (n) => Math.round((Number(n) || 0) * 100)
  const cap = isNotToExceed(request) ? Number(request.spending_cap) || 0 : 0
  const basis = cap > 0 ? 'cap' : 'po'
  const invoiced = cents(computeInvoicedTotal(request))
  const expected = cents(basis === 'cap' ? cap : computePoTotals(request).grandTotal)
  const diff = invoiced - expected
  return {
    invoiced: invoiced / 100,
    expected: expected / 100,
    diff: diff / 100,
    state: diff > 0 ? 'over' : diff < 0 ? 'under' : 'equal',
    basis,
  }
}

const moneyText = (n) => formatMoney(n)

// The sentence behind the invoice indicator, for its hover text.
export function invoiceMatchText(match) {
  const against = match.basis === 'cap' ? 'spending cap' : 'PO total'
  const gap =
    match.state === 'equal' ? 'matches' : `${moneyText(Math.abs(match.diff))} ${match.state === 'over' ? 'over' : 'under'}`
  return `Invoiced ${moneyText(match.invoiced)} against the ${against} of ${moneyText(match.expected)} — ${gap}`
}

// Spare parts on issued POs whose parts haven't all been received: they're
// already counted in the inventory view (flagged as not on the shelf yet) but
// only join real stock when the parts are marked received. Keyed
// "projectId:partGcsId" -> { qty, pos: [{ label, qty }] }.
export function incomingStockByKey(requests) {
  const map = new Map()
  for (const r of requests || []) {
    if (r.status !== 'issued' || partsStatus(r) === 'received') continue
    const label = r.po_number || `#${r.id}`
    for (const l of r.purchase_request_lines || []) {
      if (!lineCountsInStock(l)) continue
      const qty = Number(l.quantity) || 0
      if (qty <= 0) continue
      const key = `${r.project_id}:${l.part_gcs_id}`
      const entry = map.get(key) || { qty: 0, pos: [] }
      entry.qty += qty
      const existing = entry.pos.find((p) => p.label === label)
      if (existing) existing.qty += qty
      else entry.pos.push({ label, qty })
      map.set(key, entry)
    }
  }
  return map
}

// Sum of every invoice on file for a request, regardless of approval/paid
// state -- what's actually been billed against it so far.
export function computeInvoicedTotal(request) {
  const invoices = request?.invoices || []
  return invoices.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0)
}

// Only meaningful for a Not to Exceed PO with a cap set -- flags once
// invoiced amounts run past it, so accounting/the requester can catch it
// regardless of how many invoices are still unapproved or unpaid.
export function isOverSpendingCap(request) {
  if (!isNotToExceed(request)) return false
  const cap = Number(request?.spending_cap)
  if (!cap) return false
  return computeInvoicedTotal(request) > cap
}

// One role per step of the PO process, plus the other roles the app needs.
// Strictly additive, same as before -- admin only grants Admin-tab editing,
// not any of these. 'purchase_rec_approval' and 'po_issue' can additionally
// be scoped to specific entities (see ENTITY_SCOPED_ROLES below); every
// other role here is company-wide.
export const PO_ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'ticketing', label: 'Ticketing' },
  { value: 'purchase_req', label: 'Purchase Rec' },
  // A sub-group of Purchase Rec: may create a request on behalf of someone else (add_po_prepared_by.sql)
  { value: 'purchase_req_proxy', label: 'Rec for Others' },
  { value: 'purchase_rec_approval', label: 'Purchase Rec Approval' },
  { value: 'po_issue', label: 'Purchaser' },
  { value: 'invoice_matching', label: 'Invoice Matching' },
  { value: 'invoice_approval', label: 'Payment Approval' },
  { value: 'payment', label: 'Payment' },
  { value: 'vendor_approval', label: 'Vendor Approval' },
  // May change the amounts on the Budget tab (add_budget_role.sql); admin can too
  { value: 'budget', label: 'Budget' },
]

// Roles whose access can be narrowed to specific entities via the Users
// tab's "Entity Assignments" table (user_role_entities). A role holder with
// no rows there sees every entity, same as before this existed.
export const ENTITY_SCOPED_ROLES = [
  'purchase_req',
  'purchase_rec_approval',
  'po_issue',
  'invoice_matching',
  'invoice_approval',
  'payment',
]

// How a part line relates to inventory. Parts can't be added to an entity's
// inventory list from a PO -- that stays a guarded, separate job -- so a part
// line is one of:
//   spare       a part already on the entity's list, kept as a spare:
//               receiving the PO adds it to stock
//   used        a part on the entity's list that is used straight away (e.g.
//               in the service on the same PO): never added to stock
//   consumable  anything else that isn't tracked: free text, no master-list
//               link, and capped per unit (CONSUMABLE_MAX_UNIT_COST)
// A part that is neither on the list nor a consumable belongs in a service
// line instead.
//
// The per-unit cap is an admin setting (Admin > Settings, stored in app_settings and
// enforced again by the database). Screens read it through getConsumableMaxUnitCost();
// App sets it once the setting loads. The default only applies until then.
export const DEFAULT_CONSUMABLE_MAX_UNIT_COST = 1000
let consumableMaxUnitCost = DEFAULT_CONSUMABLE_MAX_UNIT_COST
export const getConsumableMaxUnitCost = () => consumableMaxUnitCost
export function setConsumableMaxUnitCost(value) {
  const n = Number(value)
  consumableMaxUnitCost = Number.isFinite(n) && n >= 0 ? n : DEFAULT_CONSUMABLE_MAX_UNIT_COST
}

// inventory_mode is the draft's choice ('spare' | 'used' | 'consumable', or ''
// when a line still has to be answered); inventory_action is the stored form.
export const INVENTORY_MODE_TO_ACTION = {
  spare: 'spare',
  used: 'used_immediately',
  consumable: 'consumable',
  // Written only by a Stock Transfer; the form never offers it as a choice, it just keeps it
  // (so editing the PO can't turn it into a spare that receiving would count a second time).
  transfer: 'transfer',
}

export const INVENTORY_ACTION_TO_MODE = {
  transfer: 'transfer',
  spare: 'spare',
  add_existing: 'spare', // older "list part not on the entity's list" -- still a part to count
  used_immediately: 'used',
  consumable: 'consumable',
}

export const blankPurchaseRequestLine = (lineType = 'part') => ({
  _tempId: crypto.randomUUID(),
  line_type: lineType,
  part_gcs_id: null,
  description: '',
  quantity: '1',
  unit_cost: '',
  partSearch: '',
  inventory_mode: 'spare',
  vendor_part_number: '',
})

// Has anything been entered on a draft part line at all? (The untouched
// default line is not "content" -- it just isn't saved.)
export function partLineHasContent(line) {
  return Boolean(
    line.part_gcs_id ||
      (line.description || '').trim() ||
      (line.vendor_part_number || '').trim() ||
      Number(line.unit_cost) > 0
  )
}

// A consumable over the per-unit cap is not allowed -- it would be a real
// part being waved past the inventory counters.
export function consumableOverCap(line) {
  return line.inventory_mode === 'consumable' && Number(line.unit_cost) > consumableMaxUnitCost
}

// Has the person said how this part line relates to inventory? Every part
// line with content has to answer that -- it can't just be left unlinked,
// because that is how a part that needs counting gets skipped.
export function partLineIsComplete(line) {
  if (line.inventory_mode === 'consumable') {
    return Boolean((line.description || '').trim()) && !consumableOverCap(line)
  }
  if (['spare', 'used', 'transfer'].includes(line.inventory_mode)) return Boolean(line.part_gcs_id)
  return false
}

// Does receiving this saved part line add it to stock? Only spares do; a line
// with no action at all is an older ordinary list part and counted as before.
// (A 'transfer' line comes from a Stock Transfer, which already moved the stock.)
export function lineCountsInStock(line) {
  if (line.line_type !== 'part' || !line.part_gcs_id) return false
  return !['used_immediately', 'consumable', 'transfer'].includes(line.inventory_action)
}

// One line of plain English about what a saved part line does with inventory,
// for the approver and the PO detail view. `received` is whether the PO's
// parts have been received yet. Null for service lines.
export function describeLineInventory(line, entityName, received) {
  if (line.line_type !== 'part') return null
  const where = entityName ? `${entityName}'s inventory` : "the entity's inventory"
  switch (line.inventory_action) {
    case 'used_immediately':
      return 'Used immediately — not added to inventory'
    case 'consumable':
      return 'Consumable — not tracked in inventory'
    case 'transfer':
      return 'Stock transfer between entities — the stock already moved when the transfer was saved'
    case 'add_new':
    case 'not_tracked':
      return 'Uses an older inventory option that no longer exists — edit the request and choose Spare, Used immediately or Consumable'
    default:
      return line.part_gcs_id ? (received ? `Added to ${where} as a spare` : `Spare — added to ${where} when received`) : null
  }
}

// A user's `name` is their login email (it's what sign-in and the ticket
// system match on), so it can't be reworded. `display_name` is the friendly
// name an admin gives them, shown anywhere a person is named; people without
// one still show their email.
export function userDisplayName(user) {
  return (user?.display_name || '').trim() || user?.name || ''
}

export function findUserName(users, id) {
  if (!id) return '—'
  const user = users.find((u) => u.id === id)
  return (user && userDisplayName(user)) || '—'
}

// What goes on a PO's "Authorized by" line: whoever approved the request, their
// saved signature image (if they've drawn/uploaded one) and when they approved.
// Null until the request has been approved.
export function approvalStamp(users, request) {
  if (!request?.approved_by) return null
  const user = (users || []).find((u) => u.id === request.approved_by)
  return {
    name: user ? userDisplayName(user) : '',
    signature: user?.signature || null,
    date: request.approved_at ? new Date(request.approved_at) : null,
  }
}

// Who raised the PO (printed on it as the Requisitioner); blank until it has been submitted.
export function requisitionerName(users, request) {
  const user = request?.requested_by ? (users || []).find((u) => u.id === request.requested_by) : null
  return user ? userDisplayName(user) : ''
}

// Roles are strictly additive and independent — admin included. Admin only
// grants Admin-tab editing; it does NOT imply any other capability, so a
// user who should also approve, receive, etc. needs those roles ticked too.
export function userHasRole(user, role) {
  if (!user?.roles) return false
  return user.roles.includes(role)
}

export function isAdmin(user) {
  return userHasRole(user, 'admin')
}

// A vendor-logon account (managed from the Vendors table, not the Users
// table) — only ever sees the Purchase Orders tab, and only their own
// vendor's actually-issued POs. No other role check ever grants this.
export function isVendorUser(user) {
  return userHasRole(user, 'vendor')
}

// Can edit the Master List / Required Inventory / Inventory On Hand.
export function canEditInventory(user) {
  return userHasRole(user, 'inventory')
}

// `projectId` is optional -- omit it to just ask whether the user holds the
// role at all (showing the New Request button), pass it to also check the
// entity against their assignments.
// Why this user can't submit this draft for approval ('' when they can). A draft belongs to the person who
// created it (purchase_requests.requested_by is set when the draft is first saved) and only that person submits
// it, so the PO can't end up "from" someone else. A draft from before owners were recorded (no requested_by)
// can be submitted by anyone who can create requests, who then becomes its requester. Admin is not an exception.
//
// On behalf of someone else (people with the Rec for Others role, add_po_prepared_by.sql): requested_by is the person
// the request is FOR and who stays responsible for it (receiving, invoice review, closing -- everything that keys off
// the requester), and prepared_by is the person who actually made it. Only the preparer submits the draft. prepared_by
// is empty for an ordinary request (same person), so `draftOwnerId` is "whoever made it" either way.
export function draftOwnerId(request) {
  return request?.prepared_by || request?.requested_by || null
}

export function draftSubmitBlockReason(user, request, users) {
  if (!canCreatePurchaseRequests(user, request?.project_id)) return "You don't have permission to submit requests."
  const owner = draftOwnerId(request)
  if (owner && owner !== user?.id) {
    return `Only ${findUserName(users || [], owner)} can submit this draft.`
  }
  // a draft for someone else can only go in by a person still allowed to prepare requests for others
  if (request?.requested_by && request.requested_by !== user?.id && !canPrepareForOthers(user)) {
    return "You no longer have permission to submit a request on someone else's behalf."
  }
  return ''
}

// Purchase Rec people who may also create a request on behalf of another person (the "Rec for Others" sub-group).
export function canPrepareForOthers(user) {
  return userHasRole(user, 'purchase_req') && userHasRole(user, 'purchase_req_proxy')
}

// A request made by one person for another ("Prepared by X" shows beside the requester).
export function isPreparedForOther(request) {
  return Boolean(request?.prepared_by && request?.requested_by && request.prepared_by !== request.requested_by)
}

export function canCreatePurchaseRequests(user, projectId) {
  if (!userHasRole(user, 'purchase_req')) return false
  if (projectId === undefined || projectId === null) return true
  return isEntityAllowed(user, 'purchase_req', projectId)
}

// The entities a user may act on for a role -- everything when they have no
// assignments for it.
export function entitiesAllowedFor(user, role, projects) {
  return (projects || []).filter((p) => isEntityAllowed(user, role, p.id))
}

// A draft stays editable by anyone who can create requests (matching how
// "Edit Draft" always worked). Once submitted, only the original requester
// (or an admin) can still adjust it -- most useful while an approver has put
// it on hold and is waiting on a fix, since otherwise a hold would just be a
// dead end with no way to act on the reason for it.
export function canEditPurchaseRequest(user, request) {
  if (!request) return false
  if (request.status === 'draft') return canCreatePurchaseRequests(user, request.project_id)
  if (request.status === 'submitted') return isAdmin(user) || user?.id === request.requested_by
  return false
}

// The PO History tab (the audit trail written by add_po_history.sql): admins, the accounting
// roles, and the people who approve and issue POs. The database enforces the same list.
export function canViewPoHistory(user) {
  if (!user || isVendorUser(user)) return false
  return ['admin', 'invoice_matching', 'invoice_approval', 'payment', 'purchase_rec_approval', 'po_issue'].some((role) =>
    userHasRole(user, role)
  )
}

// The Budget tab (budget against issued POs and approved invoices). For now only admin and the Budget role see it
// (the people who change it have to). To open it to every signed-in person later, return true here after the
// vendor check AND widen can_view_budget() in the database (add_budget_role.sql has the line to change).
// Only admin and the Budget role change the amounts (can_edit_budget() in the database).
export function canViewBudget(user) {
  if (!user || isVendorUser(user)) return false
  return isAdmin(user) || userHasRole(user, 'budget')
}

export function canEditBudget(user) {
  return !!user && !isVendorUser(user) && (isAdmin(user) || userHasRole(user, 'budget'))
}

// Accounting Audit (inventory vs accounting's books). Admin only for the launch; to open it to the accounting
// roles again, add userHasRole(user, 'invoice_matching' | 'invoice_approval' | 'payment') back here.
export function canViewAudit(user) {
  return isAdmin(user)
}

// A PO past draft is never hard-deleted -- it's voided, so the row, its
// activity log and its invoices stay on file for accounting. Admin-only, same
// as delete was. Refused once stock or money has moved: parts received (stock
// was already added) or any invoice/receipt on file -- those have to be
// reversed first. A closed PO is finished, so it can't be voided either.
// Invoices and receipts that are merely attached (not approved for payment or paid) don't stop a void:
// they stay on the voided PO, where they can still be opened.
export function voidBlockReason(user, request) {
  if (!request || !isAdmin(user)) return 'Only an admin can void a PO.'
  if (['draft', 'voided', 'closed'].includes(request.status)) return 'This PO cannot be voided.'
  if (poHasParts(request) && request.received_at) {
    return 'Its parts have been received into stock — reverse that with an inventory adjustment first.'
  }
  const invoices = request.invoices || []
  if (invoices.some((inv) => inv.paid)) return 'An invoice on it has been paid — clear that payment first.'
  if (invoices.some((inv) => inv.approved)) return 'An invoice on it is approved for payment — withdraw that approval first.'
  return null
}

// The PO Ledger is for accounting only: anyone holding invoice matching,
// invoice approval or payment. Company-wide view -- the ledger isn't narrowed
// by entity assignment, since accounting reconciles across every entity.
//
// Switched off for now (not yet known whether accounting wants it): the tab
// button, the tab itself and the access guard in App.jsx all go through this,
// so flipping PO_LEDGER_ENABLED back to true is all it takes to bring it back.
export const PO_LEDGER_ENABLED = false

export function canViewPoLedger(user) {
  if (!PO_LEDGER_ENABLED) return false
  return (
    userHasRole(user, 'invoice_matching') ||
    userHasRole(user, 'invoice_approval') ||
    userHasRole(user, 'payment')
  )
}

// Which bucket a PO line falls in for the PO Ledger, derived from how it was
// set up. Deliberately plain descriptions of what happened to the item, not
// accounting classifications (asset vs expense) -- accounting decides that.
export const LEDGER_CATEGORY_LABELS = {
  inventory: 'Inventory (spare)',
  used: 'Used on site',
  consumable: 'Consumable',
  service: 'Service',
}

export function lineLedgerCategory(line) {
  if (line.line_type === 'service') return 'service'
  if (line.inventory_action === 'used_immediately') return 'used'
  if (line.inventory_action === 'consumable') return 'consumable'
  return 'inventory'
}

// A rejected request is sent back to the person who submitted it (or an admin),
// who returns it to a draft to fix and submit again.
export function canReopenRejected(user, request) {
  if (request?.status !== 'rejected') return false
  return isAdmin(user) || (Boolean(user?.id) && user.id === request.requested_by)
}

// Its own explicit role now, decoupled from Purchase Rec -- only used to
// decide whether to show the "Ticketing" link; the ticket system re-checks
// eligibility itself on login regardless.
export function canAccessTicketing(user) {
  return isAdmin(user) || userHasRole(user, 'ticketing') || isVendorUser(user)
}

// A user's entity_scopes field (attached by App.jsx from the
// user_role_entities table) maps role -> array of project ids they're
// scoped to. No rows for that role = unscoped = every entity, so granting
// an entity-scoped role doesn't silently lock someone out until an admin
// gets around to assigning entities.
export function isEntityAllowed(user, role, projectId) {
  const scope = user?.entity_scopes?.[role]
  if (!scope || scope.length === 0) return true
  return scope.includes(projectId)
}

// `request` is optional -- omit it to just check whether the user holds the
// role at all (e.g. deciding whether to show a tab), pass it to also check
// that specific request's entity against their assigned scope.
//
// Someone holding the role can approve their own requests too, for now.
export function canApproveRequests(user, request) {
  if (!userHasRole(user, 'purchase_rec_approval')) return false
  if (!request) return true
  return isEntityAllowed(user, 'purchase_rec_approval', request.project_id)
}

export function canIssuePurchaseOrder(user, request) {
  if (!userHasRole(user, 'po_issue')) return false
  if (!request) return true
  return isEntityAllowed(user, 'po_issue', request.project_id)
}

// The "Email a Reminder" button (reminders.js): only the Purchaser (admin does not imply it, like every other role).
export function canSendReminders(user) {
  return userHasRole(user, 'po_issue')
}

// "Vendor contacted" marker on an issued PO (add_vendor_contacted.sql): set when Email Vendor is pressed
// ('email') or by hand for a vendor reached outside the site ('manual'). The columns only exist once the SQL
// has been run, so the marker is hidden until then.
export function vendorContactReady(request) {
  return !!request && 'vendor_contacted_at' in request
}

export function isVendorContacted(request) {
  return !!request?.vendor_contacted_at
}

// An issued PO the vendor has not been told about yet: it stays in the Purchaser's "My POs to Issue" and the
// Purchaser is the one responsible for its next action. A PO that already has an invoice or receipt obviously
// reached the vendor, so it isn't held here (nor is one on a database without the vendor-contacted column).
export function vendorContactPending(request) {
  return (
    request?.status === 'issued' &&
    vendorContactReady(request) &&
    !isVendorContacted(request) &&
    !(request.invoices?.length || request.receipts?.length)
  )
}

// Same people who can issue it can say the vendor has been told, once it has its PO number.
export function canMarkVendorContacted(user, request) {
  return (
    vendorContactReady(request) &&
    !!request.po_number &&
    (request.status === 'issued' || request.status === 'closed') &&
    canIssuePurchaseOrder(user, request)
  )
}

// Whoever created the purchase request is the one who must confirm its
// receipt (Work Status) and the one who can add receipts to the new
// Receipts & Invoices table below — not just anyone holding the general
// "receive" role. For a service PO, the vendor who did the work can also
// upload the service report / a receipt themselves (a parts receipt/photo
// still stays internal-only, since the vendor isn't the one physically
// receiving the parts).
export function canConfirmReceipt(user, request) {
  if (user?.id && user.id === request?.requested_by) return true
  if (isVendorUser(user) && poHasServices(request) && !poHasParts(request) && user?.vendor_id === request?.vendor_id) {
    return true
  }
  return false
}

// Approving or rejecting a vendor someone asked for -- its own company-wide
// role (a vendor isn't tied to one entity). Admin doesn't imply it, same as
// every other role here.
export function canApproveVendors(user) {
  return userHasRole(user, 'vendor_approval')
}

// Vendors that existed before approval did, and ones an admin adds directly,
// have no approval_status of their own to speak of -- they count as approved.
export function vendorApprovalStatus(vendor) {
  return vendor?.approval_status || 'approved'
}

// A deactivated vendor is kept on file (and its POs carry on) but can't take new work. Vendors from
// before deactivation existed have no `active` value and count as active.
export function isVendorActive(vendor) {
  return vendor?.active !== false
}

// Why a request can't go forward on this vendor yet, or null if it can.
export function vendorBlockReason(vendor) {
  if (vendor && !isVendorActive(vendor)) {
    return `${vendor.name} has been deactivated as a vendor — choose another vendor, or ask an admin to reactivate it.`
  }
  const status = vendorApprovalStatus(vendor)
  if (status === 'pending') return `${vendor.name} is still pending approval as a vendor.`
  if (status === 'rejected') {
    return `${vendor.name} was rejected as a vendor${vendor.rejection_reason ? ` (${vendor.rejection_reason})` : ''} — choose another vendor.`
  }
  return null
}

// Adding an invoice and matching it to a receipt -- its own role, separate
// from approving or paying it.
export function canMatchInvoices(user, request) {
  if (!userHasRole(user, 'invoice_matching')) return false
  return !request || isEntityAllowed(user, 'invoice_matching', request.project_id)
}

// --- The invoice approval flow ----------------------------------------------------
// An invoice moves through these stages, each owned by someone different:
//   matching          accounting (Invoice Matching) pairs it with a receipt -- or it's on a pre-paid PO
//   review            the requisitioner (whoever raised the PO) reviews and approves the pair
//   payment_approval  a supervisor (the Invoice Approval role) approves it for payment, in batches
//   to_pay            accounting (the Payment role) pays it outside the system...
//   paid              ...then confirms each one paid, with the date and a reference
// An approver can instead send it back to accounting with a reason: 'returned' until
// accounting resubmits it. `invoice.reviewed` / `invoice.approved` / `invoice.paid` are the
// three sign-offs; the stage is worked out from them (add_invoice_approval_flow.sql).
export const INVOICE_STAGE_LABELS = {
  matching: 'Needs a receipt matched',
  returned: 'Sent back to accounting',
  review: 'With the requisitioner',
  payment_approval: 'Waiting on payment approval',
  to_pay: 'Approved — ready to pay',
  paid: 'Paid',
}

// False until add_invoice_approval_flow.sql has been run: the invoice rows don't have the
// new columns yet, and the flow falls back to how it used to work.
export function invoiceFlowReady(invoice) {
  return Boolean(invoice) && 'reviewed' in invoice
}

export function invoiceStage(invoice, request) {
  if (invoice?.paid) return 'paid'
  if (invoice?.returned_at) return 'returned'
  if (invoice?.approved) return 'to_pay'
  if (invoice?.reviewed) return 'payment_approval'
  if (!invoice?.matched_receipt_id && !isPrepaid(request)) return 'matching'
  // Before the SQL is run there is no requisitioner review: a matched invoice goes straight
  // to the approver, as it used to.
  return invoiceFlowReady(invoice) ? 'review' : 'payment_approval'
}

// The person who raised the PO reviews its invoices; an admin can stand in for them.
function isRequisitioner(user, request) {
  return isAdmin(user) || (Boolean(user?.id) && user.id === request?.requested_by)
}

// Approving for payment is the Invoice Approval role (relabelled Payment Approval in the
// Users tab), which can be limited to certain entities like the other steps.
function isPaymentApprover(user, request) {
  if (!userHasRole(user, 'invoice_approval')) return false
  return !request || isEntityAllowed(user, 'invoice_approval', request.project_id)
}

export function canReviewInvoice(user, invoice, request) {
  return invoiceStage(invoice, request) === 'review' && isRequisitioner(user, request)
}

// Taking back the requisitioner's approval, while the supervisor hasn't acted on it yet.
export function canUndoReview(user, invoice, request) {
  return (
    invoiceFlowReady(invoice) &&
    !isInvoiceHeld(invoice) &&
    invoiceStage(invoice, request) === 'payment_approval' &&
    isRequisitioner(user, request)
  )
}

// An invoice can be put on hold -- by the requisitioner while it waits for their review, by a supervisor
// while it waits for payment approval or once approved but not yet paid -- and released later
// (add_invoice_hold.sql, add_invoice_hold_at_review.sql). A held invoice stays where it is in the
// list, but can't be approved or confirmed paid until it is released; sending it back to accounting
// clears the hold. `invoiceHoldReady` is false until that SQL has been run.
export function invoiceHoldReady(invoice) {
  return Boolean(invoice) && 'held_at' in invoice
}

export function isInvoiceHeld(invoice) {
  return Boolean(invoice?.held_at)
}

export function canHoldInvoice(user, invoice, request) {
  if (!invoiceHoldReady(invoice) || isInvoiceHeld(invoice)) return false
  const stage = invoiceStage(invoice, request)
  // A flagged invoice (over its PO) can only be dealt with by voiding and regenerating the PO.
  if (stage === 'review') return !isInvoiceOverPo(invoice) && isRequisitioner(user, request)
  return ['payment_approval', 'to_pay'].includes(stage) && isPaymentApprover(user, request)
}

// Whoever can hold it at its current step releases it (the requisitioner at their review, the supervisor
// after); an admin can too, so a hold can't get stuck.
export function canReleaseInvoice(user, invoice, request) {
  if (!isInvoiceHeld(invoice)) return false
  if (isAdmin(user)) return true
  return invoiceStage(invoice, request) === 'review' ? isRequisitioner(user, request) : isPaymentApprover(user, request)
}

// An invoice flagged as for MORE than its PO (add_invoice_over_po.sql): the PO can't just be paid over its total, so
// the requisitioner's only way forward is to void the PO and regenerate it at the new amount. The person adding
// the invoice flags it; nothing shows until the SQL has been run (`invoiceOverPoReady`).
export function invoiceOverPoReady(invoice) {
  return Boolean(invoice) && 'exceeds_po' in invoice
}

export function isInvoiceOverPo(invoice) {
  return Boolean(invoice?.exceeds_po)
}

// Flagging (or clearing the flag) is for whoever adds and matches invoices, while it is still waiting for the requisitioner.
export function canFlagInvoiceOverPo(user, invoice, request) {
  return (
    invoiceOverPoReady(invoice) &&
    ['matching', 'review'].includes(invoiceStage(invoice, request)) &&
    (isAdmin(user) || canMatchInvoices(user, request))
  )
}

// Why a PO can't be voided and regenerated right now (null = it can). Same limits as voiding, except the invoice
// that triggered it is allowed to be on the PO.
export function regenerateBlockReason(request, invoice) {
  if (request?.status !== 'issued') return 'Only an issued PO can be voided and regenerated.'
  if (poHasParts(request) && request.received_at) {
    return 'Its parts have been received into stock — reverse that with an inventory adjustment first.'
  }
  const others = (request.invoices || []).filter((inv) => inv.id !== invoice?.id)
  if (others.some((inv) => inv.paid)) return 'Another invoice on this PO has been paid — clear that payment first.'
  if (others.some((inv) => inv.approved)) return 'Another invoice on this PO is approved for payment — withdraw that approval first.'
  return null
}

export function canRegeneratePo(user, invoice, request) {
  return isInvoiceOverPo(invoice) && canReviewInvoice(user, invoice, request)
}

export function canApproveInvoice(user, invoice, request) {
  return invoiceStage(invoice, request) === 'payment_approval' && isPaymentApprover(user, request)
}

// Taking back a payment approval, while the invoice hasn't been paid.
export function canWithdrawApproval(user, invoice, request) {
  return invoiceStage(invoice, request) === 'to_pay' && isPaymentApprover(user, request)
}

export function canPayInvoice(user, invoice, request) {
  return invoiceStage(invoice, request) === 'to_pay' && canManagePayment(user, request)
}

// Either approver can send an invoice back to accounting from their own step.
export function canReturnInvoice(user, invoice, request) {
  if (!invoiceFlowReady(invoice)) return false
  const stage = invoiceStage(invoice, request)
  if (stage === 'review') return !isInvoiceOverPo(invoice) && canReviewInvoice(user, invoice, request)
  if (stage === 'payment_approval') return canApproveInvoice(user, invoice, request)
  return false
}

// Accounting fixes what was wrong (or re-matches it) and sends it round again.
export function canResubmitInvoice(user, invoice, request) {
  return invoiceStage(invoice, request) === 'returned' && (isAdmin(user) || canMatchInvoices(user, request))
}

// Admins can delete any invoice. Invoice Matching can delete one at any stage before it is approved for
// payment (matching, review, payment approval, or sent back), e.g. to upload a corrected one in its place;
// once it is approved for payment or paid only an admin can.
// The requisitioner (who raised the PO) can also delete an invoice they uploaded themselves, on the same terms.
export function canDeleteInvoice(user, invoice, request) {
  if (isAdmin(user)) return true
  const stage = invoiceStage(invoice, request)
  if (stage === 'to_pay' || stage === 'paid') return false
  return canMatchInvoices(user, request) || ownsUpload(user, invoice, request)
}

// The person who raised the PO, or Invoice Matching, deleting a file they uploaded themselves.
function ownsUpload(user, upload, request) {
  if (!user?.id || upload?.uploaded_by !== user.id) return false
  return user.id === request?.requested_by || canMatchInvoices(user, request)
}

// Admins can delete any receipt. Invoice Matching and the requisitioner can delete a receipt they uploaded, unless
// it is matched to an invoice that is already approved for payment or paid (that would break the match).
export function canDeleteReceipt(user, receipt, request) {
  if (isAdmin(user)) return true
  if (!ownsUpload(user, receipt, request)) return false
  return !(request?.invoices || []).some((inv) => {
    if (inv.matched_receipt_id !== receipt.id) return false
    const stage = invoiceStage(inv, request)
    return stage === 'to_pay' || stage === 'paid'
  })
}

// Marking an invoice paid and setting the manual Payment Status dropdown.
export function canManagePayment(user, request) {
  if (!userHasRole(user, 'payment')) return false
  return !request || isEntityAllowed(user, 'payment', request.project_id)
}

// Downloading the PO's PDF: the Purchaser (who can also print and email it, from approval on) and, once the PO is
// issued, accounting -- Invoice Matching and Payment -- who need it to check invoices against (limited to their own
// entities like those roles are). Download only; printing and emailing the vendor stay with the Purchaser.
export function canDownloadPoPdf(user, request) {
  if (!request?.po_number || (request.status !== 'issued' && request.status !== 'closed')) return false
  return canMatchInvoices(user, request) || canManagePayment(user, request)
}

export function isApprovedOrLater(status) {
  return ['approved', 'issued', 'closed'].includes(status)
}

// A submitted request can already be previewed as a full PO -- markup, tax,
// and grand total included -- so an approver can see exactly what they'd be
// signing off on before approving it. Printing/emailing it to the vendor
// still waits for isApprovedOrLater, since there's no real PO number yet.
export function canPreviewPo(status) {
  return status === 'submitted' || isApprovedOrLater(status)
}

// Named person(s) who actually hold a given role — since roles are strictly
// additive now (admin included), there's no fallback: if nobody has ticked
// the role, nobody can act on it yet.
export function usersWithRole(users, role) {
  return (users || []).filter((u) => u.active && u.roles?.includes(role)).map((u) => userDisplayName(u))
}

// Describes what has to happen next for a purchase request, and names
// whoever's responsible for it, for the Purchase Orders summary list.
export function nextStepInfo(request, users) {
  switch (request.status) {
    case 'draft':
      return { step: 'Submit', who: findUserName(users, request.requested_by) }
    case 'submitted': {
      const names = usersWithRole(users, 'purchase_rec_approval')
      return {
        step: request.on_hold ? 'On Hold' : 'Approval',
        who: names.length ? names.join(', ') : '—',
      }
    }
    case 'approved': {
      const names = usersWithRole(users, 'po_issue')
      return { step: 'Issue PO', who: names.length ? names.join(', ') : '—' }
    }
    case 'issued': {
      const workDone = isWorkFullyDone(request)
      const paymentStatus = computePaymentStatus(request)
      if (workDone && paymentStatus === 'paid') {
        return { step: 'Close PO', who: findUserName(users, request.requested_by) }
      }
      // Until the vendor has been told about the PO (Email Vendor, or marked contacted by hand) the Purchaser has
      // the next move: the requisitioner can't receive anything and accounting can't expect an invoice yet.
      if (vendorContactPending(request)) {
        return { step: 'Email Vendor', who: usersWithRole(users, 'po_issue').join(', ') || '—' }
      }
      if (!workDone) {
        return { step: 'Receive/Complete', who: findUserName(users, request.requested_by) }
      }
      return { step: 'Invoicing', who: usersWithRole(users, 'invoice_matching').join(', ') || '—' }
    }
    case 'closed':
      return { step: 'Done', who: null }
    case 'rejected':
      return { step: 'Revise or drop', who: findUserName(users, request.requested_by) }
    case 'voided':
      return { step: 'Voided', who: null }
    default:
      return { step: '—', who: null }
  }
}

export function lineTotal(line) {
  const qty = Number(line.quantity) || 0
  const cost = Number(line.unit_cost) || 0
  return qty * cost
}

// The company's mailing address as it appears on every printed PO, top-right
// "Bill To" block and footer, regardless of project — fixed, never
// per-project or database-driven.
export const COMPANY_ADDRESS_BLOCK = [
  'c/o Great Circle Solar Management Corp',
  '#1210-330 Bay St',
  'Toronto, ON M5H 2S6',
  'O: 416.366.4227',
]

// The email addresses a PO can tell vendors to send invoices to (picked in the PO draft
// screen). The first is the default, used for any PO that hasn't picked one.
export const PO_INVOICE_EMAIL_OPTIONS = ['ap@greatcirclesolar.com', 'repower@greatcirclesolar.com']
export const PO_INVOICE_EMAIL = PO_INVOICE_EMAIL_OPTIONS[0]

// The address this PO sends invoices to (and, as it always has, all other correspondence).
export const poInvoiceEmail = (request) => request?.invoice_email || PO_INVOICE_EMAIL

// The numbered instructions at the foot of a PO, on screen/print and in the emailed PDF
// alike -- one list so the two can't drift apart.
export function poInstructions(request) {
  const email = poInvoiceEmail(request)
  return [
    `Please send the invoice to: ${email}`,
    'Enter this note in accordance with the prices, terms, delivery method, and specifications listed above.',
    'Notify GCS immediately if PO number or work order is not specified.',
    'Reference the PO number on the invoice.',
    `Send all correspondence to: ${email}`,
  ]
}

// Budget category (and sub-category, if one was chosen) as shown on the PO header.
export function budgetCategoryLabel(request) {
  const category = request?.budget_categories?.name
  if (!category) return '-'
  const sub = request?.budget_subcategories?.name
  const initiative = request?.budget_initiatives?.name
  return [category, sub, initiative].filter(Boolean).join(' / ')
}

// --- Ticket links -------------------------------------------------------------------
// A PO can point at a ticket in the ticket system (a separate database, so no foreign key):
//   ticket_system_ticket_id      the ticket's id, when the PO was created from the ticket
//   ticket_system_ticket_code    '06-26-001' for a ticket shown as TK-06-26-001
//   ticket_system_ticket_number  42 for an older ticket shown as TK-00042
// Typing a ticket in here stores the code or the number; the ticket system finds it from that.

// What someone typed -> { code, number } (one of them set), { empty: true }, or null if it
// isn't a ticket number. Accepts "TK-06-26-001", "06-26-001", "TK-00042", "42".
export function parseTicketRef(input) {
  const text = String(input ?? '').trim()
  if (!text) return { empty: true }
  const code = text.match(/^(?:TK-?)?(\d{2}-\d{2}-\d{3})$/i)
  if (code) return { code: code[1], number: null }
  const number = text.match(/^(?:TK-?)?(\d{1,9})$/i)
  if (number && Number(number[1]) > 0) return { code: null, number: Number(number[1]) }
  return null
}

// "TK-06-26-001" / "TK-00042", or null when the PO isn't linked to a ticket.
export function ticketRefLabel(request) {
  if (request?.ticket_system_ticket_code) return 'TK-' + request.ticket_system_ticket_code
  const n = request?.ticket_system_ticket_number
  return n === null || n === undefined ? null : 'TK-' + String(n).padStart(5, '0')
}

// Where the label should link to in the ticket system (null when not linked).
export function ticketRefUrl(request) {
  if (request?.ticket_system_ticket_id) return TICKETING_URL + '/tickets/' + request.ticket_system_ticket_id
  if (request?.ticket_system_ticket_code) {
    return TICKETING_URL + '/tickets/find?code=' + encodeURIComponent(request.ticket_system_ticket_code)
  }
  const n = request?.ticket_system_ticket_number
  return n === null || n === undefined ? null : TICKETING_URL + '/tickets/find?number=' + n
}

// Today's date in the person's own time zone as yyyy-mm-dd (what a date input wants).
export function todayLocal() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

// Every date on the site is shown as yyyy/mm/dd (and a time as hh:mm, 24-hour) -- one place, so it stays
// that way. Takes a Date, an ISO timestamp, or a yyyy-mm-dd date column. A bare yyyy-mm-dd is read as a
// local date, so it can't slip a day the way `new Date('2026-10-09')` (read as UTC) does west of Greenwich.
const pad2 = (n) => String(n).padStart(2, '0')
function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const bare = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value))
  const d = bare ? new Date(Number(bare[1]), Number(bare[2]) - 1, Number(bare[3])) : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatDate(value) {
  const d = toDate(value)
  return d ? `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}` : ''
}

export function formatDateTime(value) {
  const d = toDate(value)
  return d ? `${formatDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : ''
}

// Who may link POs to each other (RelatedPos): anyone who works on POs or invoices.
export function canLinkPos(user) {
  return (
    isAdmin(user) ||
    ['purchase_req', 'purchase_rec_approval', 'po_issue', 'invoice_matching', 'invoice_approval', 'payment'].some((role) => userHasRole(user, role))
  )
}

// Whether the PO page and list show a Site (the optional sub_projects row under its entity, e.g. one of Firelight
// Solar's rooftops). A site that is only the entity again (a ground-mount entity) isn't asked for and isn't shown
// there; it is still stored on the PO, and the PO document (print view, PDF) carries a Site row only when it is shown.
export function locationVisible(request) {
  return isMultiSite(request) || (!request?.projects?.po_no_site && Boolean(request?.sub_projects?.name) && !locationIsSiteItself(request.sub_projects, request.projects))
}

// A PO for several of an entity's sites at once (Firelight Solar rooftops): purchase_requests.multi_sites holds
// [{ id, name }, ...] (names saved with it, so the PO reads the same even if a site is later renamed) and
// sub_project_id is left empty. add_multi_site_pos.sql adds the column; before it is run nothing has one.
export function isMultiSite(request) {
  return Array.isArray(request?.multi_sites) && request.multi_sites.length > 0
}

// The Site text for a PO: its one site's name, or "Multiple sites" (with the names after it when `detail`).
export function poSiteName(request, detail = false) {
  if (isMultiSite(request)) {
    return detail ? `Multiple sites: ${request.multi_sites.map((s) => s.name).join(', ')}` : 'Multiple sites'
  }
  return request?.sub_projects?.name || ''
}

// A site that is just the entity again (a ground-mount entity's one site, "Alfred" under "SunE Alfred LP"):
// every word of the site's name is also in the entity's name once company words (SunE / SunEd / LP / Solar ...) are
// dropped and spellings are unified ("Highway" = "Hwy", "South" = "S", "2S" = "2 S"). So "Hwy 2", "Hwy 2S" and
// "Highway 2 South" are all the same as "SunE Hwy 2S LP", and "Norfolk" is the same as "SunEd Norfolk LP". The other
// way round doesn't count: a rooftop called "Firelight Roof A" is not Firelight Solar LP itself. A name with the
// entity's name in brackets ("Newboro 1 (Ray)" under "SunE Ray LP") is also that entity's own site.
const NAME_FILLER = new Set(['sune', 'suned', 'sunedison', 'lp', 'llc', 'inc', 'ltd', 'solar', 'farm', 'the', 'and'])
const NAME_SPELLING = { highway: 'hwy', south: 's', north: 'n', east: 'e', west: 'w' }
const siteNameWords = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/([a-z])(?=[0-9])|([0-9])(?=[a-z])/g, (_m, a, b) => `${a ?? b} `)
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => NAME_SPELLING[w] ?? w)
    .filter((w) => !NAME_FILLER.has(w))
export function locationIsSiteItself(location, site) {
  const b = new Set(siteNameWords(site?.name))
  const inEntity = (words) => words.length > 0 && words.every((w) => b.has(w))
  // "Newboro 1 (Ray)": a name with the entity's own name in brackets is that entity's one site.
  const bracketed = /\(([^)]*)\)/.exec(String(location?.name || ''))
  if (bracketed && inEntity(siteNameWords(bracketed[1]))) return true
  return inEntity(siteNameWords(location?.name))
}

// Does an entity ask which site a PO is for? Only when it has one that isn't the entity itself (Firelight Solar's
// rooftops do; a ground-mount entity doesn't). An entity with projects.po_no_site ticked (Admin > Entities) never asks,
// whatever its site rows are called.
export function siteNeedsLocation(site, subProjects, typeEntityIds = null) {
  return !site?.po_no_site && entitySites(subProjects, site?.id, typeEntityIds).some((sp) => !locationIsSiteItself(sp, site))
}

// The sites (sub_projects rows) a PO for this entity can pick: the ones that belong to it plus any other entity's
// site that Admin > Sites has made "also available" to it (sub_projects.also_project_ids, add_site_extra_entities.sql;
// this is how Firelight Operations LP offers every rooftop and ground-mount site). Before that SQL is run the column
// is missing and only an entity's own sites come back. Sorted by name so a long list is easy to scan.
// `typeEntityIds` (the entities of the PO's budget type, a Set) narrows the sites borrowed from other entities: a site is
// offered under a budget type only if its own (home) entity is in that type, so Firelight Operations LP, which is in both
// Regular Operations types, gets the rooftop sites under Rooftop and the ground-mount sites under Ground Mount.
export function entitySites(subProjects, entityId, typeEntityIds = null) {
  if (!entityId) return []
  return (subProjects || [])
    .filter(
      (sp) =>
        sp.project_id === entityId ||
        (Array.isArray(sp.also_project_ids) &&
          sp.also_project_ids.includes(entityId) &&
          (!typeEntityIds || typeEntityIds.has(sp.project_id)))
    )
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }))
}

// Re-billing ("Chargeable Expense"): a PO from an entity that can re-bill (projects.can_rebill: Firelight Operations LP,
// maybe Firelight Solar LP; Admin > Entities) can be marked chargeable and say which entity it is re-billed to
// (purchase_requests.rebill_project_id, add_po_rebill_entity.sql). Such a PO counts against the budget of the entity it
// is re-billed to, not the one that issued it (budgetEntityId, used by the Budget tab). Before the SQL is run no entity
// has a can_rebill field, the Chargeable box shows for every entity as it always did, and nothing is re-billed.
export function rebillReady(projects) {
  return (projects || []).some((p) => 'can_rebill' in p)
}
export function rebillEntityId(request) {
  return request?.chargeable_expense && request?.rebill_project_id ? request.rebill_project_id : null
}
// The entity whose budget a PO is spent against.
export function budgetEntityId(request) {
  return rebillEntityId(request) ?? request?.project_id
}
// "No", "Yes", or "Yes - re-billed to <entity>" for the PO page and ledger.
export function chargeableText(request, projects) {
  if (!request?.chargeable_expense) return 'No'
  const to = rebillEntityId(request) ? (projects || []).find((p) => p.id === request.rebill_project_id)?.name : ''
  return to ? `Yes - re-billed to ${to}` : 'Yes'
}

// Re-billing is automatic now (add_budget_types.sql): a PO from an entity that can re-bill (Admin > Entities > Can re-bill
// expenses: FLOPS) under a budget category that re-bills (budget_categories.rebills: the O&M Overage categories) is a
// chargeable expense, and has to say which other entity it is re-billed to. There is no tick box any more.
// Before the SQL is run no category has the field and nothing is decided automatically.
export function categoryRebillReady(categories) {
  return (categories || []).some((c) => 'rebills' in c)
}
export function poRebillRequired(projects, categories, projectId, categoryId) {
  if (!rebillReady(projects) || !categoryRebillReady(categories)) return false
  const entity = (projects || []).find((p) => p.id === projectId)
  const category = (categories || []).find((c) => c.id === categoryId)
  return Boolean(entity?.can_rebill && category?.rebills)
}
// A budget type's name, with "(retired)" after one that is no longer offered on new POs.
export function programLabel(program) {
  if (!program) return ''
  return program.active === false ? `${program.name} (retired)` : program.name
}

// A yyyy-mm-dd date column for display.
export const formatDateOnly = formatDate

// What a date input holds (yyyy-mm-dd) from the yyyy/mm/dd a person types; '' if it isn't a real date.
export function parseTypedDate(text) {
  const m = /^\s*(\d{4})[/.\-\s]+(\d{1,2})[/.\-\s]+(\d{1,2})\s*$/.exec(String(text || ''))
  if (!m) return ''
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const check = new Date(y, mo - 1, d)
  if (check.getFullYear() !== y || check.getMonth() !== mo - 1 || check.getDate() !== d) return ''
  return `${y}-${pad2(mo)}-${pad2(d)}`
}

// The name an approval batch is created with. Once add_payment_batch_numbers.sql has been run the database replaces it
// with the batch number (PB-26-001); this is only what shows before then. Deliberately not "payment run": the invoices
// are only approved for payment at that point, not paid.
export function defaultBatchName() {
  return `Approved invoice batch ${formatDate(new Date())}`
}

// How a payment batch is shown: its number, e.g. "PB-26-007" (assigned by the database, add_payment_batch_numbers.sql).
// Before that SQL is run a batch has no number, so its name and id are shown instead.
export function paymentBatchLabel(batch) {
  return batch.batch_number || `${batch.name} (#${batch.id})`
}

// Every dollar amount on the site is shown with thousands separators and two decimals: 1,234.50.
// formatAmount is the bare number (for a column whose heading already says it is money);
// formatMoney adds the $.
export const formatAmount = (n) =>
  Number(n || 0).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const formatMoney = (n) => (Number(n) < 0 ? '-$' + formatAmount(-Number(n)) : '$' + formatAmount(n))

// The same, in whole dollars (1,234) -- for the Budget tab, where cents would only be noise.
export const formatAmountWhole = (n) => Number(n || 0).toLocaleString('en-CA', { maximumFractionDigits: 0 })

// Total of a list of { amount, currency } entries, never adding across currencies:
// "$1,234.00 CAD" or, with a mix, "$1,234.00 CAD · $500.00 USD".
export function totalsByCurrencyText(entries) {
  const byCurrency = new Map()
  for (const { amount, currency } of entries) {
    const code = (currency || 'CAD').toUpperCase()
    byCurrency.set(code, (byCurrency.get(code) || 0) + (Number(amount) || 0))
  }
  if (byCurrency.size === 0) return formatMoney(0)
  return [...byCurrency.entries()].map(([code, total]) => `${formatMoney(total)} ${code}`).join(' · ')
}

// Single source of truth for the PO cost breakdown, shared by the printed PO
// layout and the vendor email body so the two can never disagree. Order of
// operations mirrors the printed template exactly:
//   Subtotal -> Credit -> Shipping/Handling -> Vendor Mark-Up (on parts only)
//   -> Sales Tax (on Subtotal + Shipping + Mark-Up - Credit) -> Grand Total
export function computePoTotals(request) {
  const lines = request?.purchase_request_lines || []
  const subtotal = lines.reduce((sum, l) => sum + lineTotal(l), 0)
  const partSubtotal = lines
    .filter((l) => l.line_type === 'part')
    .reduce((sum, l) => sum + lineTotal(l), 0)

  // Markup and shipping/handling only apply when the PO has part lines (the
  // markup itself only ever applies to those lines) -- a services-only PO never
  // carries either, even if a stale value is still sitting on the row.
  const hasParts = linesHaveParts(lines)
  const credit = Number(request?.credit) || 0
  const shipping = hasParts ? Number(request?.shipping_handling) || 0 : 0
  const markupRate = hasParts ? Number(request?.markup_rate) || 0 : 0
  const taxRate = Number(request?.tax_rate) || 0

  const markupAmount = partSubtotal * (markupRate / 100)
  const taxableBase = subtotal + shipping + markupAmount - credit
  const taxAmount = taxableBase * (taxRate / 100)
  const grandTotal = subtotal - credit + shipping + markupAmount + taxAmount

  return { subtotal, partSubtotal, credit, shipping, markupRate, markupAmount, taxRate, taxAmount, grandTotal }
}

// Builds a mailto: link addressed to the vendor for a purchase request that
// has moved past approval, so a purchaser can hand it to their own email
// client to send. Returns null when the vendor has no email on file.
// Subject line of the email to a vendor: the PO and the entity it is for, e.g.
// "Purchase Order PO-06-26-001 - SunE Rutley LP".
export function poEmailSubject(request) {
  const label = request?.po_number || '#' + request?.id
  const entity = request?.projects?.name
  return entity ? 'Purchase Order ' + label + ' - ' + entity : 'Purchase Order ' + label
}

export function buildPoMailto(request) {
  const vendorEmail = request?.vendors?.email
  if (!vendorEmail) return null

  const poLabel = request.po_number || `#${request.id}`
  const subject = poEmailSubject(request)

  const lineLines = (request.purchase_request_lines || []).map((l) => {
    const label =
      l.line_type === 'part'
        ? `${l.parts?.gcs_id ?? l.part_gcs_id} — ${l.parts?.gcs_part_id || ''} — ${descriptionOneLine(l.parts?.description)}`
        : l.description || 'Service'
    const cost = l.unit_cost !== null && l.unit_cost !== undefined ? ` @ ${formatMoney(l.unit_cost)}` : ''
    return `  - ${label} (Qty ${l.quantity}${cost})`
  })

  const totals = computePoTotals(request)
  const currency = request.currency || 'CAD'

  const bodyLines = [
    `Purchase Order ${poLabel}`,
    ...(request.program_name ? [`Project: ${request.program_name}`] : []),
    `Entity: ${request.projects?.name || '—'}`,
    ...(poSiteName(request) ? [`Site: ${poSiteName(request)}`] : []),
    ...(vendorAddressText(request?.vendors) ? [`Ship to / Address: ${vendorAddressText(request.vendors)}`] : []),
    '',
    'Line Items:',
    ...(lineLines.length ? lineLines : ['  (none)']),
    '',
    `Subtotal: ${formatMoney(totals.subtotal)}`,
    `Credit: -${formatMoney(totals.credit)}`,
    `Shipping/Handling: ${formatMoney(totals.shipping)}`,
    `Vendor Mark-Up (${totals.markupRate.toFixed(1)}%): ${formatMoney(totals.markupAmount)}`,
    `Sales Taxes (${totals.taxRate.toFixed(1)}%): ${formatMoney(totals.taxAmount)}`,
    `Grand Total: ${formatMoney(totals.grandTotal)}`,
    `Currency: ${currency}`,
  ]
  if (request.notes) {
    bodyLines.push('', `Notes: ${request.notes}`)
  }

  const body = bodyLines.join('\n')
  return `mailto:${vendorEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

// Narrows the parts list to those whose GCS P/N, Part ID, Manufacturer P/N or
// Description contain the search text — used to pick a part on a purchase
// request line.
export function filterPartsForSearch(parts, search) {
  const q = (search || '').trim().toLowerCase()
  if (!q) return parts
  return parts.filter((p) =>
    [String(p.gcs_id ?? ''), p.gcs_part_id, p.manufacturer_part_number, p.description]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(q))
  )
}
