// Flattened { request, invoice } rows for the "My Invoices to Pay" view: invoices the
// supervisor has approved for payment and that accounting hasn't confirmed paid yet.
// Accounting pays them outside the system (in a batch), then comes back and confirms
// each one here with the date it was paid and a reference. Like the approvals table its
// rows are invoices, not purchase requests. The list can be narrowed to one payment batch. An invoice
// the supervisor has put on hold stays listed but can't be confirmed paid until it is released.
import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { findUserName, formatMoney, isInvoiceHeld, paymentBatchLabel, totalsByCurrencyText, formatDate, formatDateTime } from '../utils'
import { DateRangeFilter, DateSortHeader, useDateRange } from './DateRange'
import { ColumnFilterBar, FilterTh, byAmount, useColumnFilters } from './ColumnFilter'
import PaymentConfirm from './PaymentConfirm'

const approvedAt = ({ invoice }) => invoice.approved_at
const NO_BATCH = 'none'

// Excel-style column filters (see ColumnFilter.jsx).
const COLUMNS = [
  { key: 'invoice', label: 'Invoice #', values: ({ invoice }) => invoice.invoice_number },
  { key: 'amount', label: 'Amount', values: ({ invoice }) => formatMoney(invoice.amount), sort: byAmount },
  { key: 'po', label: 'PO #', values: ({ request }) => request.po_number || '#' + request.id },
  { key: 'entity', label: 'Entity', values: ({ request }) => request.projects?.name },
  { key: 'vendor', label: 'Vendor', values: ({ request }) => request.vendors?.name },
]

const amountsOf = (pairs) => pairs.map(({ request, invoice }) => ({ amount: invoice.amount, currency: request.currency }))

function MyInvoicesToPayTable({ invoicesToPay, toggleExpandedPo, handlePayInvoice, poActionBusyId, users, paymentBatchSummaries, programName }) {
  const [batchFilter, setBatchFilter] = useState('')
  const summaries = paymentBatchSummaries || []
  const byId = new Map(summaries.map((s) => [s.batch.id, s]))

  // Batches that still have something to pay, for the filter; plus "no batch" for invoices
  // approved before batches existed, when there are any.
  const openBatchIds = new Set(invoicesToPay.map(({ invoice }) => invoice.payment_batch_id).filter((id) => byId.has(id)))
  const openBatches = summaries.filter((s) => openBatchIds.has(s.batch.id))
  const hasUnbatched = invoicesToPay.some(({ invoice }) => !byId.has(invoice.payment_batch_id))
  const showBatches = summaries.length > 0

  // A chosen batch that has since been paid in full (or emptied) drops out of the dropdown: fall
  // back to showing everything rather than an empty list under a filter that can't be seen.
  const activeFilter =
    batchFilter === NO_BATCH ? (hasUnbatched ? NO_BATCH : '') : openBatchIds.has(Number(batchFilter)) ? batchFilter : ''
  const inFilter = invoicesToPay.filter(({ invoice }) => {
    if (!activeFilter) return true
    if (activeFilter === NO_BATCH) return !byId.has(invoice.payment_batch_id)
    return String(invoice.payment_batch_id) === activeFilter
  })
  const range = useDateRange(inFilter, approvedAt)
  // Budget Type (Regular O&M, Repower ...) sits after Entity once budget types exist; it is filterable like the others.
  const hasBudgetTypes = !!programName
  const baseColumns = useMemo(
    () => (hasBudgetTypes ? [...COLUMNS.slice(0, 4), { key: 'program', label: 'Budget Type', values: ({ request }) => programName(request.program_id) }, ...COLUMNS.slice(4)] : COLUMNS),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- programName is rebuilt each render; only whether it exists matters
    [hasBudgetTypes]
  )
  const columns = useMemo(
    () => (showBatches ? [...baseColumns, { key: 'batch', label: 'Batch', values: ({ invoice }) => (byId.get(invoice.payment_batch_id) ? paymentBatchLabel(byId.get(invoice.payment_batch_id).batch) : '') }] : baseColumns),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- byId is rebuilt from paymentBatchSummaries each render
    [showBatches, paymentBatchSummaries, baseColumns]
  )
  const filters = useColumnFilters(range.listed, columns)
  const listed = filters.filtered
  const total = listed.reduce((sum, { invoice }) => sum + Number(invoice.amount || 0), 0)
  const heldCount = listed.filter(({ invoice }) => isInvoiceHeld(invoice)).length
  const chosenBatch = activeFilter && activeFilter !== NO_BATCH ? byId.get(Number(activeFilter)) : null

  const batchOf = (invoice) => byId.get(invoice.payment_batch_id)?.batch

  // The list as a spreadsheet, to work from while paying the batch.
  function exportList() {
    const rows = listed.map(({ request, invoice }) => ({
      'Batch #': batchOf(invoice) ? paymentBatchLabel(batchOf(invoice)) : '',
      Vendor: request.vendors?.name || '',
      'PO #': request.po_number || `#${request.id}`,
      ...(programName ? { 'Budget Type': programName(request.program_id) } : {}),
      Entity: request.projects?.name || '',
      'Budget category': request.budget_categories?.name || '',
      'PO description': request.description || '',
      'Invoice #': invoice.invoice_number || '',
      Amount: Number(invoice.amount || 0),
      Currency: request.currency || 'CAD',
      'Approved by': invoice.approved_by ? findUserName(users, invoice.approved_by) : '',
      'Approved on': invoice.approved_at ? formatDateTime(invoice.approved_at) : '',
      'Invoice file': invoice.file_url ? 'Open invoice' : '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const headers = Object.keys(rows[0] || {})
    // Columns sized to their longest entry (not too wide), amounts as real numbers, and the invoice file as a short
    // clickable link.
    ws['!cols'] = headers.map((h) => ({ wch: Math.min(48, Math.max(h.length, ...rows.map((r) => String(r[h] ?? '').length)) + 2) }))
    listed.forEach(({ invoice }, i) => {
      const amountCell = ws[XLSX.utils.encode_cell({ r: i + 1, c: headers.indexOf('Amount') })]
      if (amountCell) amountCell.z = '#,##0.00'
      const fileCell = ws[XLSX.utils.encode_cell({ r: i + 1, c: headers.indexOf('Invoice file') })]
      if (fileCell && invoice.file_url) fileCell.l = { Target: invoice.file_url, Tooltip: 'Open the invoice' }
    })
    ws['!autofilter'] = { ref: ws['!ref'] }
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Invoices to pay')
    XLSX.writeFile(wb, `invoices-to-pay-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2>
          My Invoices to Pay ({listed.length})
          {listed.length > 0 && (
            <span className="sub">
              {' '}
              — {formatMoney(total)} outstanding{heldCount > 0 ? `, ${heldCount} on hold` : ''}
            </span>
          )}
        </h2>
        <div className="header-actions">
          {showBatches && (
            <select aria-label="Payment batch" value={activeFilter} onChange={(e) => setBatchFilter(e.target.value)}>
              <option value="">All batches</option>
              {openBatches.map(({ batch, items }) => (
                <option key={batch.id} value={batch.id}>
                  {paymentBatchLabel(batch)} — {items.filter(({ invoice }) => invoice.paid).length} of {items.length} paid
                </option>
              ))}
              {hasUnbatched && <option value={NO_BATCH}>Approved before batches</option>}
            </select>
          )}
          <DateRangeFilter range={range} what="approved" />
          <button className="btn-secondary" onClick={exportList} disabled={listed.length === 0}>
            Download List (Excel)
          </button>
        </div>
      </div>
      <p className="sub" style={{ margin: '0 0 8px' }}>
        These have been approved for payment. Pay them, then confirm each one here with the date paid and a reference.
        Once every invoice on a PO is paid, the requisitioner can close it.
      </p>
      {chosenBatch && (
        <p className="sub" style={{ margin: '0 0 8px' }}>
          <strong>{paymentBatchLabel(chosenBatch.batch)}</strong> — approved by {findUserName(users, chosenBatch.batch.approved_by)} on{' '}
          {formatDate(chosenBatch.batch.approved_at)}: {chosenBatch.items.length} invoice
          {chosenBatch.items.length === 1 ? '' : 's'}, {totalsByCurrencyText(amountsOf(chosenBatch.items))},{' '}
          {chosenBatch.items.filter(({ invoice }) => invoice.paid).length} paid so far.
        </p>
      )}

      <ColumnFilterBar filters={filters} shown={listed.length} />
      {listed.length === 0 ? (
        <div className="empty">
          {invoicesToPay.length === 0
            ? 'No invoices approved for payment are waiting.'
            : 'No invoices match the batch, date range or column filters.'}
        </div>
      ) : (
        <div className="sheet-wrap">
          <table className="sheet">
            <colgroup>
              <col style={{ width: '10%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '11%' }} />
              {hasBudgetTypes && <col style={{ width: '10%' }} />}
              <col style={{ width: '12%' }} />
              {showBatches && <col style={{ width: '13%' }} />}
              <col style={{ width: '12%' }} />
              <col />
            </colgroup>
            <thead>
              <tr className="header-row">
                <FilterTh filters={filters} col="invoice">Invoice #</FilterTh>
                <FilterTh filters={filters} col="amount" className="center-cell">Amount</FilterTh>
                <FilterTh filters={filters} col="po">PO #</FilterTh>
                <FilterTh filters={filters} col="entity">Entity</FilterTh>
                {hasBudgetTypes && <FilterTh filters={filters} col="program">Budget Type</FilterTh>}
                <FilterTh filters={filters} col="vendor">Vendor</FilterTh>
                {showBatches && (
                  <FilterTh filters={filters} col="batch">
                    Batch
                  </FilterTh>
                )}
                <DateSortHeader range={range} label="Approved" />
                <th></th>
              </tr>
            </thead>
            <tbody>
              {listed.map(({ request, invoice }) => (
                <tr key={invoice.id}>
                  <td>
                    {invoice.invoice_number || '—'}
                    {isInvoiceHeld(invoice) && <div style={{ color: 'var(--warn)', fontWeight: 600 }}>On hold</div>}
                  </td>
                  <td className="center-cell">{formatMoney(invoice.amount)}</td>
                  <td>{request.po_number || `#${request.id}`}</td>
                  <td className="nowrap-cell">{request.projects?.name || '—'}</td>
                  {hasBudgetTypes && <td>{programName(request.program_id) || '—'}</td>}
                  <td>{request.vendors?.name || '—'}</td>
                  {showBatches && <td>{batchOf(invoice) ? paymentBatchLabel(batchOf(invoice)) : '—'}</td>}
                  <td>
                    {invoice.approved_at ? formatDate(invoice.approved_at) : '—'}
                    {invoice.approved_by && (
                      <div className="sub" style={{ margin: 0 }}>
                        {findUserName(users, invoice.approved_by)}
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn-secondary" onClick={() => toggleExpandedPo(request.id, listed.map((x) => x.request.id))}>
                        View
                      </button>
                      {isInvoiceHeld(invoice) ? (
                        <span className="sub" style={{ margin: 0 }}>
                          Held by {findUserName(users, invoice.held_by)}: {invoice.hold_reason || '—'}
                        </span>
                      ) : (
                        <PaymentConfirm
                          busy={poActionBusyId === request.id}
                          onConfirm={(details) => handlePayInvoice(invoice, true, details)}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default MyInvoicesToPayTable
