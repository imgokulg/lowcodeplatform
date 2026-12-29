import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable,
  useSensor, useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  LayoutGrid, Layers3, Database, BarChart3, Search, Plus, Bell, ChevronDown,
  GripVertical, Trash2, Copy, Save, Eye, Settings2, TextCursorInput, Hash,
  CalendarDays, CheckSquare, Mail, Phone, Link, Calculator, LogOut,
  X, Clock3, CircleHelp, Menu, ChevronRight, Building2, Link2, Pencil, FileText, ArrowUp, ArrowDown,
} from 'lucide-react'
import { FieldInput, FormRenderer, displayValue, normalizeFields, optionsOf, validateAll } from './FormRenderer'
import type { DesignerField, FieldType, Values } from './FormRenderer'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, api, apiBase, publicFormUrl, resetCsrf } from './api'
import { OrgPage, atLeast, roleLabels } from './OrgPage'
import type { Membership, Role } from './OrgPage'

type Application = { id: string; name: string; description?: string; status: string; organizationId: string; organizationName: string; myRole?: Role }
type Me = { userId: string; username: string; displayName: string; memberships: Membership[] }
type Form = { id: string; name: string; description?: string; publishedVersion?: number }
type ReportColumn = { key: string; label: string }
type Report = { id: string; name: string; formId: string; reportType: string; configuration?: { columns?: ReportColumn[] } }
type ColumnDraft = { key: string; label: string; selected: boolean }
type RenameTarget = { kind: 'app' | 'form' | 'report'; id: string; name: string; description: string }
type EntryRecord = { id: string; payload: Values; createdAt: string }

const systemColumns: Array<{ key: string; label: string; source: string }> = [
  { key: '_created_by', label: 'Created by', source: 'created_by' },
  { key: '_created_at', label: 'Created at', source: 'created_at' },
  { key: '_updated_by', label: 'Modified by', source: 'updated_by' },
  { key: '_updated_at', label: 'Modified at', source: 'updated_at' },
  { key: '_submitted_ip', label: 'Submitted from IP', source: 'submitted_ip' },
]

const fieldPalette: Array<{ type: FieldType; label: string; icon: ReactNode }> = [
  { type: 'TEXT', label: 'Text', icon: <TextCursorInput size={18} /> },
  { type: 'TEXTAREA', label: 'Text area', icon: <TextCursorInput size={18} /> },
  { type: 'NUMBER', label: 'Number', icon: <Hash size={18} /> },
  { type: 'DATE', label: 'Date', icon: <CalendarDays size={18} /> },
  { type: 'DATETIME', label: 'Date & time', icon: <Clock3 size={18} /> },
  { type: 'BOOLEAN', label: 'Checkbox', icon: <CheckSquare size={18} /> },
  { type: 'SELECT', label: 'Dropdown (single)', icon: <ChevronDown size={18} /> },
  { type: 'MULTI_SELECT', label: 'Dropdown (multi)', icon: <Layers3 size={18} /> },
  { type: 'LOOKUP', label: 'Lookup (other form)', icon: <Link2 size={18} /> },
  { type: 'EMAIL', label: 'Email', icon: <Mail size={18} /> },
  { type: 'PHONE', label: 'Phone', icon: <Phone size={18} /> },
  { type: 'URL', label: 'URL', icon: <Link size={18} /> },
  { type: 'FORMULA', label: 'Formula', icon: <Calculator size={18} /> },
]

function Modal({ open, title, children, onClose, wide }: { open: boolean; title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  if (!open) return null
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} onMouseDown={event => event.stopPropagation()}>
        <div className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        {children}
      </div>
    </div>
  )
}

function PaletteItem({ type, label, icon, onAdd }: { type: FieldType; label: string; icon: ReactNode; onAdd: (type: FieldType) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `palette-${type}`, data: { source: 'palette', type } })
  return <button ref={setNodeRef} type="button" className={`palette-item ${isDragging ? 'dragging' : ''}`} {...listeners} {...attributes} onClick={() => onAdd(type)}><span>{icon}</span>{label}<GripVertical size={15} /></button>
}

function DesignerFieldCard({ field, selected, onSelect, onDelete, onDuplicate }: {
  field: DesignerField; selected: boolean; onSelect: () => void; onDelete: () => void; onDuplicate: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.id })
  const style = { transform: CSS.Transform.toString(transform), transition }
  return (
    <div ref={setNodeRef} style={style} className={`canvas-field ${selected ? 'selected' : ''} ${isDragging ? 'dragging' : ''}`} onClick={onSelect}>
      <button type="button" className="drag-handle" {...listeners} {...attributes} aria-label="Reorder field"><GripVertical size={17} /></button>
      <div className="field-preview">
        <label>{field.label}<span>{field.configuration.required ? ' *' : ''}</span><em className="type-badge">{field.type.replace('_', ' ')}</em></label>
        {field.type === 'LOOKUP'
          ? <div className="formula-preview">Lookup: {String(field.configuration.sourceFormName || 'choose a form')} → {String(field.configuration.sourceFieldLabel || 'field')}</div>
          : <FieldInput field={field} value={undefined} onChange={() => undefined} choices={optionsOf(field)} disabled />}
      </div>
      <div className="field-actions">
        <button type="button" onClick={event => { event.stopPropagation(); onDuplicate() }} aria-label="Duplicate"><Copy size={15} /></button>
        <button type="button" onClick={event => { event.stopPropagation(); onDelete() }} aria-label="Delete"><Trash2 size={15} /></button>
      </div>
    </div>
  )
}

function App() {
  const [authenticated, setAuthenticated] = useState(false)
  const [me, setMe] = useState<Me | null>(null)
  const [registering, setRegistering] = useState(false)
  const [currentOrgId, setCurrentOrgId] = useState(() => localStorage.getItem('currentOrgId') ?? '')
  const location = useLocation()
  const navigate = useNavigate()
  const seg = location.pathname.split('/').filter(Boolean)
  const applicationId = seg[0] === 'apps' ? seg[1] ?? '' : ''
  const section = seg[2]
  const urlFormId = section === 'forms' ? seg[3] ?? '' : ''
  const entriesMode = seg[4] === 'entries'
  const reportId = section === 'reports' ? seg[3] ?? '' : ''
  const tab = seg[0] === 'org' ? 'org' : !applicationId ? 'applications' : section === 'reports' ? 'reports' : urlFormId && entriesMode ? 'records' : 'forms'
  const designerOpen = Boolean(urlFormId) && !entriesMode
  const formId = designerOpen ? urlFormId : ''
  const entryFormId = entriesMode ? urlFormId : ''
  const goSection = (suffix: string) => {
    const target = applicationId || applicationsRef.current[0]?.id
    navigate(target ? `/apps/${target}${suffix}` : '/apps')
  }
  const goApp = () => navigate(applicationId ? `/apps/${applicationId}` : '/apps')
  const [applications, setApplications] = useState<Application[]>([])
  const applicationsRef = useRef<Application[]>([])
  applicationsRef.current = applications
  const [forms, setForms] = useState<Form[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [applicationModal, setApplicationModal] = useState(false)
  const [formModal, setFormModal] = useState(false)
  const [designerFields, setDesignerFields] = useState<DesignerField[]>([])
  const [selectedFieldId, setSelectedFieldId] = useState('')
  const [activeDrag, setActiveDrag] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [mobilePane, setMobilePane] = useState<'fields' | 'canvas' | 'settings'>('canvas')
  const [paletteQuery, setPaletteQuery] = useState('')
  const [previewValues, setPreviewValues] = useState<Values>({})
  const [lookupSchemas, setLookupSchemas] = useState<Record<string, DesignerField[]>>({})
  const [entryFields, setEntryFields] = useState<DesignerField[]>([])
  const [entries, setEntries] = useState<EntryRecord[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [reportModal, setReportModal] = useState(false)
  const [editingReportId, setEditingReportId] = useState('')
  const [reportName, setReportName] = useState('')
  const [reportFormId, setReportFormId] = useState('')
  const [reportColumns, setReportColumns] = useState<ColumnDraft[]>([])
  const [reportPage, setReportPage] = useState(0)
  const [reportSize, setReportSize] = useState(100)
  const [reportSearch, setReportSearch] = useState('')
  const [reportQuery, setReportQuery] = useState('')
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({})
  const [columnQuery, setColumnQuery] = useState('{}')
  const [reportTotal, setReportTotal] = useState(0)
  const [reportReload, setReportReload] = useState(0)
  const [renameTarget, setRenameTarget] = useState<RenameTarget | null>(null)
  const [reportData, setReportData] = useState<{ report: Report; fields: DesignerField[]; rows: Values[] } | null>(null)
  const [entryModal, setEntryModal] = useState(false)
  const [editingEntryId, setEditingEntryId] = useState('')
  const [entryValues, setEntryValues] = useState<Values>({})
  const [entryErrors, setEntryErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 4500)
    return () => window.clearTimeout(timer)
  }, [message])

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )

  const loadMe = () => api('/api/v1/auth/me').then((data: Me & { authenticated: boolean }) => {
    setMe(data)
    setAuthenticated(true)
    setCurrentOrgId(current => data.memberships.some(m => m.organizationId === current) ? current : data.memberships[0]?.organizationId ?? '')
  })

  useEffect(() => { loadMe().catch(() => setAuthenticated(false)) }, [])

  useEffect(() => { if (currentOrgId) localStorage.setItem('currentOrgId', currentOrgId) }, [currentOrgId])

  useEffect(() => {
    if (!authenticated || !currentOrgId) { setApplications([]); return }
    setLoading(true)
    api(`/api/v1/applications?page=0&size=100&organizationId=${currentOrgId}`)
      .then(page => setApplications(page.items)).catch(() => setError('Unable to load applications'))
      .finally(() => setLoading(false))
  }, [authenticated, currentOrgId])

  useEffect(() => {
    if (!applicationId) return
    api(`/api/v1/applications/${applicationId}/forms?page=0&size=100`)
      .then(page => setForms(page.items)).catch(() => setError('Unable to load forms'))
  }, [applicationId])

  const selectedApplication = applications.find(app => app.id === applicationId)
  const currentMembership = me?.memberships.find(m => m.organizationId === currentOrgId)
  const role: Role | undefined = selectedApplication?.myRole ?? currentMembership?.role
  const canBuild = atLeast(role, 'BUILDER')
  const canEdit = atLeast(role, 'EDITOR')
  const selectedForm = forms.find(form => form.id === formId)
  const selectedField = designerFields.find(field => field.id === selectedFieldId)

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const data = new FormData(event.currentTarget)
    const body = new URLSearchParams({ username: String(data.get('username')), password: String(data.get('password')) })
    try {
      const response = await fetch(`${apiBase}/api/v1/auth/login`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
      })
      if (!response.ok) throw new Error('Invalid credentials')
      resetCsrf()
      await loadMe()
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : 'Login failed')
    }
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const data: Record<string, string> = {}
    new FormData(event.currentTarget).forEach((value, key) => { data[key] = String(value) })
    try {
      await api('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(data) })
      const body = new URLSearchParams({ username: String(data.username), password: String(data.password) })
      const response = await fetch(`${apiBase}/api/v1/auth/login`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
      })
      if (!response.ok) throw new Error('Registered, but sign-in failed. Please sign in.')
      resetCsrf()
      await loadMe()
      setRegistering(false)
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Registration failed') }
  }

  async function logout() {
    await api('/api/v1/auth/logout', { method: 'POST' })
    setAuthenticated(false)
    setMe(null)
    setApplications([])
    setForms([])
    navigate('/apps')
  }

  async function createApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      const app = await api('/api/v1/applications', {
        method: 'POST',
        body: JSON.stringify({ name: data.get('name'), description: data.get('description'), organizationId: currentOrgId }),
      })
      setApplications(items => [app, ...items])
      setApplicationModal(false)
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to create application') }
  }

  async function createForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!applicationId) return
    const data = new FormData(event.currentTarget)
    try {
      const form = await api(`/api/v1/applications/${applicationId}/forms`, {
        method: 'POST',
        body: JSON.stringify({ name: data.get('name'), description: data.get('description') }),
      })
      setForms(items => [form, ...items])
      setFormModal(false)
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to create form') }
  }

  function copyLink(id: string) {
    navigator.clipboard.writeText(publicFormUrl(id)).then(() => setMessage('Form link copied'))
  }

  function openDesigner(form: Form) {
    navigate(`/apps/${applicationId}/forms/${form.id}`)
  }

  useEffect(() => {
    if (!authenticated || !formId) return
    setDesignerFields([])
    setSelectedFieldId('')
    api(`/api/v1/forms/${formId}/schema`)
      .then(schema => {
        const fields = normalizeFields(schema)
        setDesignerFields(fields)
        if (fields[0]) setSelectedFieldId(fields[0].id)
      })
      .catch(() => setError('Unable to load form'))
  }, [authenticated, formId])

  function loadEntries(id: string) {
    return api(`/api/v1/forms/${id}/records?page=0&size=100`).then(page => setEntries(page.items))
  }

  useEffect(() => {
    if (!authenticated || !entryFormId) return
    setEntries([])
    setEntryFields([])
    api(`/api/v1/forms/${entryFormId}/published-schema`)
      .then(schema => { setEntryFields(normalizeFields(schema)); return loadEntries(entryFormId) })
      .catch(() => setError('This form is not published yet, so it has no entries page'))
  }, [authenticated, entryFormId])

  useEffect(() => {
    if (!authenticated || !applicationId) return
    api(`/api/v1/applications/${applicationId}/reports`).then(setReports).catch(() => setError('Unable to load reports'))
  }, [authenticated, applicationId])

  useEffect(() => {
    setReportData(null)
    setReportPage(0)
    setReportSearch('')
    setReportQuery('')
    setColumnFilters({})
    setColumnQuery('{}')
  }, [reportId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setReportQuery(reportSearch.trim())
      const active = Object.fromEntries(Object.entries(columnFilters).filter(([, value]) => value.trim()))
      setColumnQuery(JSON.stringify(active))
      setReportPage(0)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [reportSearch, columnFilters])

  useEffect(() => {
    if (!authenticated || !reportId) return
    api(`/api/v1/reports/${reportId}`).then(async report => {
      const [schema, result] = await Promise.all([
        api(`/api/v1/forms/${report.formId}/published-schema`),
        api(`/api/v1/reports/${reportId}/execute?page=${reportPage}&size=${reportSize}&search=${encodeURIComponent(reportQuery)}&filters=${encodeURIComponent(columnQuery)}`, { method: 'POST', body: '{}' }),
      ])
      const rows = (result.items as Array<Record<string, unknown>>).map(row => {
        let payload = row.payload ?? row.PAYLOAD
        if (typeof payload === 'string') payload = JSON.parse(payload)
        if (typeof payload === 'string') payload = JSON.parse(payload)
        const values = { ...((payload || {}) as Values) }
        for (const col of systemColumns) {
          const raw = row[col.source]
          values[col.key] = col.key.endsWith('_at') && raw ? new Date(String(raw)).toLocaleString() : (raw ?? '')
        }
        return values
      })
      const schemaFields = normalizeFields(schema)
      const columns = report.configuration?.columns as ReportColumn[] | undefined
      const fields = columns && columns.length
        ? columns.flatMap((col, index): DesignerField[] => {
            const field = schemaFields.find(f => f.key === col.key)
            if (field) return [{ ...field, label: col.label }]
            if (systemColumns.some(sys => sys.key === col.key)) return [{ id: col.key, key: col.key, label: col.label, type: 'TEXT', displayOrder: index, configuration: {} }]
            return []
          })
        : schemaFields
      setReportTotal(Number(result.totalElements) || 0)
      setReportData({ report, fields, rows })
    }).catch(() => setError('Unable to load report'))
  }, [authenticated, reportId, reportReload, reportPage, reportSize, reportQuery, columnQuery])

  function makeField(type: FieldType): DesignerField {
    const count = designerFields.length + 1
    const label = fieldPalette.find(item => item.type === type)?.label || 'Field'
    let n = count
    while (designerFields.some(field => field.key === `field_${n}`)) n++
    const configuration = type === 'SELECT' || type === 'MULTI_SELECT' ? { options: ['Option 1', 'Option 2'] } : {}
    return { id: `field-${Date.now()}-${count}`, key: `field_${n}`, label, type, displayOrder: count - 1, configuration }
  }

  async function loadLookup(field: DesignerField): Promise<string[]> {
    const source = field.configuration.sourceFormId as string
    const key = field.configuration.sourceFieldKey as string
    if (!source || !key) return []
    const page = await api(`/api/v1/forms/${source}/records?page=0&size=100`)
    const values = new Set<string>()
    for (const record of page.items as EntryRecord[]) {
      const value = record.payload?.[key]
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item !== undefined && item !== null && item !== '') values.add(String(item))
      }
    }
    return [...values]
  }

  async function ensureLookupSchema(sourceFormId: string) {
    if (!sourceFormId || lookupSchemas[sourceFormId]) return
    try {
      const fields = normalizeFields(await api(`/api/v1/forms/${sourceFormId}/schema`))
      setLookupSchemas(current => ({ ...current, [sourceFormId]: fields }))
    } catch { /* source form schema unavailable */ }
  }

  function openEntries(form: Form) {
    navigate(`/apps/${applicationId}/forms/${form.id}/entries`)
  }

  async function loadReportColumns(formIdValue: string, saved?: ReportColumn[]) {
    setReportFormId(formIdValue)
    if (!formIdValue) { setReportColumns([]); return }
    try {
      const fields = [...normalizeFields(await api(`/api/v1/forms/${formIdValue}/published-schema`)).map(field => ({ key: field.key, label: field.label })),
        ...systemColumns.map(col => ({ key: col.key, label: col.label }))]
      const byKey = new Map(fields.map(field => [field.key, field]))
      if (saved && saved.length) {
        const chosen: ColumnDraft[] = saved.filter(col => byKey.has(col.key)).map(col => ({ key: col.key, label: col.label, selected: true }))
        const rest: ColumnDraft[] = fields.filter(field => !saved.some(col => col.key === field.key)).map(field => ({ key: field.key, label: field.label, selected: false }))
        setReportColumns([...chosen, ...rest])
      } else {
        setReportColumns(fields.map(field => ({ key: field.key, label: field.label, selected: !field.key.startsWith('_') })))
      }
    } catch { setReportColumns([]); setError('Unable to load the form fields') }
  }

  function openReportBuilder(report?: Report) {
    setEditingReportId(report?.id || '')
    setReportName(report?.name || '')
    const firstForm = report?.formId || forms.find(form => form.publishedVersion)?.id || ''
    setReportModal(true)
    loadReportColumns(firstForm, report?.configuration?.columns)
  }

  function moveColumn(index: number, delta: number) {
    setReportColumns(cols => {
      const target = index + delta
      if (target < 0 || target >= cols.length) return cols
      return arrayMove(cols, index, target)
    })
  }

  function patchColumn(index: number, patch: Partial<ColumnDraft>) {
    setReportColumns(cols => cols.map((col, i) => i === index ? { ...col, ...patch } : col))
  }

  async function saveReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const columns = reportColumns.filter(col => col.selected).map(col => ({ key: col.key, label: col.label.trim() || col.key }))
    if (columns.length === 0) { setError('Select at least one field for the report'); return }
    try {
      if (editingReportId) {
        const report = await api(`/api/v1/reports/${editingReportId}`, { method: 'PUT', body: JSON.stringify({ name: reportName, configuration: { columns } }) })
        setReports(items => items.map(item => item.id === report.id ? report : item))
        setReportData(null)
        setReportModal(false)
        setMessage('Report updated')
        if (reportId) setReportReload(n => n + 1)
      } else {
        const report = await api(`/api/v1/applications/${applicationId}/reports`, {
          method: 'POST',
          body: JSON.stringify({ name: reportName, formId: reportFormId, reportType: 'TABLE', configuration: { columns } }),
        })
        setReports(items => [...items, report])
        setReportModal(false)
        setMessage('Report created')
        navigate(`/apps/${applicationId}/reports/${report.id}`)
      }
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to save report') }
  }

  async function deleteReport(report: Report) {
    if (!window.confirm(`Delete report "${report.name}"?`)) return
    try {
      await api(`/api/v1/reports/${report.id}`, { method: 'DELETE' })
      setReports(items => items.filter(item => item.id !== report.id))
      setMessage('Report deleted')
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to delete report') }
  }

  async function submitRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!renameTarget) return
    const { kind, id, name, description } = renameTarget
    try {
      if (kind === 'app') {
        const app = await api(`/api/v1/applications/${id}`, { method: 'PUT', body: JSON.stringify({ name, description }) })
        setApplications(items => items.map(item => item.id === id ? { ...item, name: app.name, description: app.description } : item))
      } else if (kind === 'form') {
        const form = await api(`/api/v1/forms/${id}`, { method: 'PATCH', body: JSON.stringify({ name, description }) })
        setForms(items => items.map(item => item.id === id ? { ...item, name: form.name, description: form.description } : item))
      } else {
        const report = await api(`/api/v1/reports/${id}`, { method: 'PUT', body: JSON.stringify({ name }) })
        setReports(items => items.map(item => item.id === id ? report : item))
        setReportData(data => data && data.report.id === id ? { ...data, report } : data)
      }
      setRenameTarget(null)
      setMessage('Renamed successfully')
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to rename') }
  }

  function newEntry() {
    setEditingEntryId('')
    setEntryValues({})
    setEntryErrors({})
    setEntryModal(true)
  }

  function editEntry(record: EntryRecord) {
    setEditingEntryId(record.id)
    setEntryValues(record.payload)
    setEntryErrors({})
    setEntryModal(true)
  }

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const errors = validateAll(entryFields, entryValues)
    setEntryErrors(errors)
    if (Object.keys(errors).length) return
    try {
      const path = editingEntryId ? `/api/v1/records/${editingEntryId}` : `/api/v1/forms/${entryFormId}/records`
      await api(path, { method: editingEntryId ? 'PUT' : 'POST', body: JSON.stringify({ payload: entryValues }) })
      setEntryModal(false)
      await loadEntries(entryFormId)
    } catch (ex) {
      if (ex instanceof ApiError && Object.keys(ex.fieldErrors).length) setEntryErrors(ex.fieldErrors)
      else setError(ex instanceof Error ? ex.message : 'Unable to save entry')
    }
  }

  async function deleteEntry(recordId: string) {
    if (!window.confirm('Delete this entry?')) return
    try {
      await api(`/api/v1/records/${recordId}`, { method: 'DELETE' })
      setEntries(items => items.filter(item => item.id !== recordId))
      setMessage('Entry deleted')
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to delete entry') }
  }

  function onDragStart(event: DragStartEvent) {
    setActiveDrag(String(event.active.id))
  }

  function addFieldOfType(type: FieldType) {
    const field = makeField(type)
    setDesignerFields(fields => [...fields, field].map((item, index) => ({ ...item, displayOrder: index })))
    setSelectedFieldId(field.id)
    setMobilePane('settings')
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveDrag(null)
    const { active, over } = event
    if (!over) return
    if (String(active.id).startsWith('palette-')) {
      const type = active.data.current?.type as FieldType
      const field = makeField(type)
      const targetIndex = designerFields.findIndex(item => item.id === over.id)
      const next = [...designerFields]
      next.splice(targetIndex >= 0 ? targetIndex : next.length, 0, field)
      setDesignerFields(next.map((item, index) => ({ ...item, displayOrder: index })))
      setSelectedFieldId(field.id)
      return
    }
    const oldIndex = designerFields.findIndex(item => item.id === active.id)
    const newIndex = designerFields.findIndex(item => item.id === over.id)
    if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
      setDesignerFields(arrayMove(designerFields, oldIndex, newIndex).map((item, index) => ({ ...item, displayOrder: index })))
    }
  }

  function updateSelected(patch: Partial<DesignerField>) {
    setDesignerFields(fields => fields.map(field => field.id === selectedFieldId ? { ...field, ...patch } : field))
  }

  function setOptions(options: string[]) {
    if (selectedField) updateSelected({ configuration: { ...selectedField.configuration, options } })
  }

  const selectedLookupSource = selectedField?.type === 'LOOKUP' ? String(selectedField.configuration.sourceFormId || '') : ''
  useEffect(() => {
    if (selectedLookupSource) ensureLookupSchema(selectedLookupSource)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLookupSource])

  async function saveDraft() {
    if (!formId || !selectedForm) return false
    try {
      await api(`/api/v1/forms/${formId}`, {
        method: 'PUT',
        body: JSON.stringify({ name: selectedForm.name, description: selectedForm.description || '', fields: designerFields }),
      })
      setMessage('Draft saved successfully')
      return true
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to save draft'); return false }
  }

  async function publishForm() {
    if (!formId || !(await saveDraft())) return
    try {
      const published = await api(`/api/v1/forms/${formId}/publish`, { method: 'POST', body: '{}' })
      setForms(items => items.map(item => item.id === formId ? { ...item, publishedVersion: published.publishedVersion } : item))
      setMessage(`Form published (v${published.publishedVersion}). Public link: ${publicFormUrl(formId)}`)
    } catch (ex) { setError(ex instanceof Error ? ex.message : 'Unable to publish form') }
  }

  function duplicateField(field: DesignerField) {
    const copy = { ...field, id: `field-${Date.now()}-${designerFields.length}`, key: `${field.key}_copy`, label: `${field.label} copy` }
    setDesignerFields(fields => {
      const index = fields.findIndex(item => item.id === field.id)
      const next = [...fields]
      next.splice(index + 1, 0, copy)
      return next.map((item, order) => ({ ...item, displayOrder: order }))
    })
  }

  function deleteField(fieldId: string) {
    setDesignerFields(fields => fields.filter(field => field.id !== fieldId).map((field, index) => ({ ...field, displayOrder: index })))
    if (selectedFieldId === fieldId) setSelectedFieldId('')
  }

  if (seg.length === 0) return <Navigate to="/apps" replace />

  if (!authenticated) return (
    <main className="login-shell">
      <div className="login-brand"><div className="brand-mark"><Layers3 size={23} /></div><span>Buildly</span></div>
      {registering ? (
        <form className="login-card" onSubmit={register}>
          <div className="login-heading"><p>Get started</p><h1>Create your account</h1></div>
          <label>Organization name<input name="organizationName" placeholder="Acme Inc." required /></label>
          <label>Username<input name="username" minLength={3} required /></label>
          <label>Display name<input name="displayName" /></label>
          <label>Email<input name="email" type="email" required /></label>
          <label>Password<input name="password" type="password" minLength={8} placeholder="At least 8 characters" required /></label>
          {error && <p className="error">{error}</p>}
          <button className="primary-button" type="submit">Create account and organization</button>
          <button type="button" className="link-button" onClick={() => { setError(''); setRegistering(false) }}>Already have an account? Sign in</button>
        </form>
      ) : (
        <form className="login-card" onSubmit={login}>
          <div className="login-heading"><p>Welcome back</p><h1>Sign in to your workspace</h1></div>
          <label>Email or username<input name="username" placeholder="admin" required /></label>
          <label>Password<input name="password" type="password" placeholder="Enter your password" required /></label>
          {error && <p className="error">{error}</p>}
          <button className="primary-button" type="submit">Sign in</button>
          <button type="button" className="link-button" onClick={() => { setError(''); setRegistering(true) }}>New here? Create an account</button>
        </form>
      )}
    </main>
  )

  return (
    <main className="platform-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Layers3 size={20} /></div><span>Buildly</span></div>
        <nav className="side-nav">
          <button className={tab === 'applications' ? 'active' : ''} onClick={() => navigate('/apps')}><LayoutGrid size={18} />Applications</button>
          <button className={tab === 'forms' ? 'active' : ''} onClick={() => goSection('')}><Database size={18} />Forms</button>
          <button className={tab === 'records' ? 'active' : ''} onClick={() => goSection('')}><Layers3 size={18} />Entries</button>
          <button className={tab === 'reports' ? 'active' : ''} onClick={() => goSection('/reports')}><BarChart3 size={18} />Reports</button>
          <button className={tab === 'org' ? 'active' : ''} onClick={() => navigate('/org')}><Building2 size={18} />Organization</button>
        </nav>
        <div className="sidebar-bottom">
          <button><CircleHelp size={18} />Help center</button>
          <div className="profile"><div className="avatar">{(me?.displayName || me?.username || 'U').slice(0, 1).toUpperCase()}</div><div><strong>{me?.displayName || me?.username}</strong><span>{role ? roleLabels[role] : ''}</span></div><button onClick={logout} aria-label="Logout"><LogOut size={16} /></button></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="workspace-switcher"><span className="workspace-icon">{(currentMembership?.organizationName || 'B').slice(0, 1).toUpperCase()}</span><div><small>Organization</small><select value={currentOrgId} onChange={event => { setCurrentOrgId(event.target.value); navigate('/apps') }}>{me?.memberships.map(m => <option key={m.organizationId} value={m.organizationId}>{m.organizationName}</option>)}</select></div></div>
          <div className="topbar-actions"><button className="icon-button mobile-only" aria-label="Logout" onClick={logout}><LogOut size={17} /></button><button className="icon-button" aria-label="Notifications"><Bell size={18} /></button><div className="avatar small">{(me?.displayName || me?.username || 'U').slice(0, 1).toUpperCase()}</div></div>
        </header>

        <div className="content">
          {error && <div className="notice">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}
          {message && <div className="notice success">{message}<button onClick={() => setMessage('')}><X size={14} /></button></div>}
          {tab === 'applications' && (
            <>
              <div className="page-heading"><div><p>Workspace</p><h1>Applications</h1></div>{atLeast(currentMembership?.role, 'BUILDER') && <button className="primary-button" onClick={() => setApplicationModal(true)}><Plus size={17} />Create application</button>}</div>
              <div className="toolbar"><div className="search-box"><Search size={17} /><input placeholder="Search applications" onChange={event => { const value = event.target.value.toLowerCase(); document.querySelectorAll<HTMLElement>('[data-app-name]').forEach(el => { el.style.display = el.dataset.appName?.includes(value) ? '' : 'none' }) }} /></div><button className="filter-button">All status<ChevronDown size={15} /></button></div>
              {loading ? <div className="empty-state"><div className="skeleton-grid"><span /><span /><span /></div></div> :
                applications.length === 0 ? <div className="empty-state"><div className="empty-icon"><LayoutGrid size={24} /></div><h2>No applications yet</h2><p>{atLeast(currentMembership?.role, 'BUILDER') ? 'Create your first application to start building forms and collecting records.' : 'No applications are shared with you in this organization yet.'}</p>{atLeast(currentMembership?.role, 'BUILDER') && <button className="primary-button" onClick={() => setApplicationModal(true)}><Plus size={17} />Create application</button>}</div> :
                  <div className="application-grid">{applications.map((app, index) =>
                    <div key={app.id} className="application-wrap" data-app-name={app.name.toLowerCase()}>
                    {atLeast(app.myRole, 'BUILDER') && <button type="button" className="icon-button card-edit" aria-label="Rename application" title="Rename" onClick={() => setRenameTarget({ kind: 'app', id: app.id, name: app.name, description: app.description || '' })}><Pencil size={14} /></button>}
                    <button className="application-card" onClick={() => navigate(`/apps/${app.id}`)}>
                      <div className={`app-icon color-${index % 4}`}>{app.name.slice(0, 1).toUpperCase()}</div>
                      <div className="card-heading"><div><h3>{app.name}</h3><p>{app.description || 'No description'}</p></div><ChevronRight size={17} /></div>
                      <div className="card-meta"><span className={`status ${app.status.toLowerCase()}`}>{app.status}</span><span>{app.organizationName} · {app.myRole ? roleLabels[app.myRole] : ''}</span></div>
                    </button></div>)}</div>}
            </>
          )}

          {tab === 'org' && me && (
            <OrgPage memberships={me.memberships} currentOrgId={currentOrgId} currentUserId={me.userId}
              onSelectOrg={setCurrentOrgId} onChanged={loadMe} onError={setError} onMessage={setMessage} />
          )}

          {tab === 'forms' && (
            <>
              <div className="page-heading"><div><p>{selectedApplication?.name || 'Application'}</p><h1>Forms</h1></div>{canBuild && <button className="primary-button" onClick={() => setFormModal(true)} disabled={!applicationId}><Plus size={17} />Create form</button>}</div>
              {!applicationId ? <div className="empty-state"><h2>Select an application</h2><p>Choose an application before creating or opening forms.</p><button className="secondary-button" onClick={() => navigate('/apps')}>View applications</button></div> :
                forms.length === 0 ? <div className="empty-state"><div className="empty-icon"><Database size={24} /></div><h2>No forms yet</h2><p>{canBuild ? 'Build a form and add fields with drag and drop.' : 'Nothing has been built here yet.'}</p>{canBuild && <button className="primary-button" onClick={() => setFormModal(true)}><Plus size={17} />Create form</button>}</div> :
                  <div className="form-list">{forms.map(form =>
                    <div key={form.id} className="form-row">
                      <div className="form-icon"><Database size={18} /></div><div className="form-row-main"><h3>{form.name}</h3><p>{form.description || 'No description'}</p>{form.publishedVersion && <p className="public-url"><a href={publicFormUrl(form.id)} target="_blank" rel="noreferrer">{publicFormUrl(form.id)}</a><button type="button" onClick={() => copyLink(form.id)}><Copy size={12} />Copy link</button></p>}</div>
                      <span className={`status ${form.publishedVersion ? 'published' : 'draft'}`}>{form.publishedVersion ? `Published v${form.publishedVersion}` : 'Draft'}</span>
                      <div className="row-actions">
                        {canBuild && <button className="secondary-button" onClick={() => setRenameTarget({ kind: 'form', id: form.id, name: form.name, description: form.description || '' })}>Rename</button>}
                        {canBuild && <button className="secondary-button" onClick={() => openDesigner(form)}><Pencil size={15} />Design</button>}
                        <button className="primary-button" disabled={!form.publishedVersion} title={form.publishedVersion ? 'Open form and manage entries' : 'Publish the form first'} onClick={() => openEntries(form)}><FileText size={15} />Open form</button>
                      </div>
                    </div>)}</div>}
            </>
          )}

          {tab === 'records' && (
            <>
              <div className="page-heading"><div><p>{selectedApplication?.name}</p><h1>{forms.find(form => form.id === entryFormId)?.name || 'Entries'}</h1>{entryFormId && <p className="public-url">Public form URL: <a href={publicFormUrl(entryFormId)} target="_blank" rel="noreferrer">{publicFormUrl(entryFormId)}</a><button type="button" onClick={() => copyLink(entryFormId)}><Copy size={12} />Copy link</button></p>}</div>
                {entryFormId && canEdit && <button className="primary-button" onClick={newEntry}><Plus size={17} />New entry</button>}</div>
              {!entryFormId ? <div className="empty-state"><div className="empty-icon"><Layers3 size={24} /></div><h2>Choose a form</h2><p>Open a published form from the Forms tab to add and view its entries.</p><button className="secondary-button" onClick={() => goApp()}>Go to forms</button></div> :
                entries.length === 0 ? <div className="empty-state"><div className="empty-icon"><FileText size={24} /></div><h2>No entries yet</h2><p>{canEdit ? 'Add the first entry for this form.' : 'Nothing has been submitted yet.'}</p>{canEdit && <button className="primary-button" onClick={newEntry}><Plus size={17} />New entry</button>}</div> :
                  <div className="table-wrap"><table className="data-table"><thead><tr>{entryFields.map(field => <th key={field.id}>{field.label}</th>)}<th /></tr></thead>
                    <tbody>{entries.map(record => <tr key={record.id}>{entryFields.map(field => <td key={field.id}>{displayValue(record.payload?.[field.key])}</td>)}
                      <td className="row-actions">{canEdit && <><button className="icon-button" aria-label="Edit entry" onClick={() => editEntry(record)}><Pencil size={15} /></button><button className="icon-button" aria-label="Delete entry" onClick={() => deleteEntry(record.id)}><Trash2 size={15} /></button></>}</td></tr>)}</tbody></table></div>}
            </>
          )}
          {tab === 'reports' && !reportId && (
            <>
              <div className="page-heading"><div><p>{selectedApplication?.name}</p><h1>Reports</h1></div>{canBuild && <button className="primary-button" onClick={() => openReportBuilder()}><Plus size={17} />Create report</button>}</div>
              {reports.length === 0 ? <div className="empty-state"><div className="empty-icon"><BarChart3 size={24} /></div><h2>No reports yet</h2><p>{canBuild ? 'Create a report to see the entries of a form as a table.' : 'No reports have been created yet.'}</p>{canBuild && <button className="primary-button" onClick={() => openReportBuilder()}><Plus size={17} />Create report</button>}</div> :
                <div className="form-list">{reports.map(report => (
                  <div key={report.id} className="form-row"><div className="form-icon"><BarChart3 size={18} /></div>
                    <div className="form-row-main"><h3>{report.name}</h3><p>Form: {forms.find(form => form.id === report.formId)?.name || report.formId}</p></div>
                    <span className="status published">{report.reportType}</span>
                    <div className="row-actions">{canBuild && <><button className="secondary-button" onClick={() => setRenameTarget({ kind: 'report', id: report.id, name: report.name, description: '' })}>Rename</button><button className="secondary-button" onClick={() => openReportBuilder(report)}>Columns</button><button className="icon-button" aria-label="Delete report" onClick={() => deleteReport(report)}><Trash2 size={15} /></button></>}<button className="primary-button" onClick={() => navigate(`/apps/${applicationId}/reports/${report.id}`)}>Open report</button></div></div>))}</div>}
            </>
          )}
          {tab === 'reports' && reportId && (
            <>
              <div className="page-heading"><div><p><a className="crumb" onClick={() => navigate(`/apps/${applicationId}/reports`)}>Reports</a></p><h1>{reportData?.report.name || 'Report'}</h1></div>{canBuild && reportData && <button className="secondary-button" onClick={() => openReportBuilder(reportData.report)}><Pencil size={15} />Edit report</button>}</div>
              {!reportData ? <p className="muted-note">Loading report…</p> : <>
                <div className="toolbar"><div className="search-box"><Search size={17} /><input value={reportSearch} placeholder="Search records" onChange={event => setReportSearch(event.target.value)} /></div></div>
                {reportData.rows.length === 0 ? <div className="empty-state"><h2>{reportQuery || columnQuery !== '{}' ? 'No matching records' : 'No data'}</h2><p>{reportQuery || columnQuery !== '{}' ? 'Try a different search term.' : 'The form behind this report has no entries yet.'}</p></div> :
                  <div className="table-wrap"><table className="data-table"><thead><tr>{reportData.fields.map(field => <th key={field.id}>{field.label}</th>)}</tr>
                    <tr className="filter-row">{reportData.fields.map(field => <th key={field.id}><input value={columnFilters[field.key] ?? ''} placeholder="Filter" aria-label={`Filter ${field.label}`} onChange={event => setColumnFilters(current => ({ ...current, [field.key]: event.target.value }))} /></th>)}</tr></thead>
                    <tbody>{reportData.rows.map((row, index) => <tr key={index}>{reportData.fields.map(field => <td key={field.id}>{displayValue(row[field.key])}</td>)}</tr>)}</tbody></table></div>}
                <div className="pager">
                  <span>{reportTotal === 0 ? '0 records' : `${reportPage * reportSize + 1}–${Math.min((reportPage + 1) * reportSize, reportTotal)} of ${reportTotal}`}</span>
                  <label>Per page <select value={reportSize} onChange={event => { setReportSize(Number(event.target.value)); setReportPage(0) }}>{[10, 25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
                  <button className="secondary-button" disabled={reportPage === 0} onClick={() => setReportPage(p => p - 1)}>Previous</button>
                  <span>Page {reportPage + 1} of {Math.max(1, Math.ceil(reportTotal / reportSize))}</span>
                  <button className="secondary-button" disabled={(reportPage + 1) * reportSize >= reportTotal} onClick={() => setReportPage(p => p + 1)}>Next</button>
                </div></>}
            </>
          )}        </div>
      </section>

      <Modal open={applicationModal} title="Create application" onClose={() => setApplicationModal(false)}>
        <form className="modal-form" onSubmit={createApplication}>
          <label>Application name<input name="name" placeholder="e.g. Inventory Management" required /></label>
          <label>Description<textarea name="description" placeholder="What is this application for?" rows={3} /></label>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setApplicationModal(false)}>Cancel</button><button className="primary-button" type="submit">Create application</button></div>
        </form>
      </Modal>
      <Modal open={reportModal} wide title={editingReportId ? 'Edit report' : 'Create report'} onClose={() => setReportModal(false)}>
        <form className="modal-form" onSubmit={saveReport}>
          <label>Report name<input value={reportName} onChange={event => setReportName(event.target.value)} placeholder="e.g. All customers" required /></label>
          <label>Form<select value={reportFormId} disabled={!!editingReportId} onChange={event => loadReportColumns(event.target.value)} required>{forms.filter(form => form.publishedVersion).map(form => <option key={form.id} value={form.id}>{form.name}</option>)}</select></label>
          <div className="column-picker">
            <p className="muted-note">Tick the fields to show, rename the column headers and arrange the order with the arrows.</p>
            {reportColumns.map((col, index) => (
              <div key={col.key} className={`column-row${col.selected ? '' : ' off'}`}>
                <input type="checkbox" checked={col.selected} onChange={event => patchColumn(index, { selected: event.target.checked })} aria-label={`Include ${col.key}`} />
                <input value={col.label} disabled={!col.selected} onChange={event => patchColumn(index, { label: event.target.value })} />
                <span className="column-key">{col.key}</span>
                <button type="button" className="icon-button" disabled={index === 0} onClick={() => moveColumn(index, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
                <button type="button" className="icon-button" disabled={index === reportColumns.length - 1} onClick={() => moveColumn(index, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
              </div>))}
          </div>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setReportModal(false)}>Cancel</button><button className="primary-button" type="submit">{editingReportId ? 'Save report' : 'Create report'}</button></div>
        </form>
      </Modal>
      <Modal open={!!renameTarget} title={`Rename ${renameTarget?.kind === 'app' ? 'application' : renameTarget?.kind}`} onClose={() => setRenameTarget(null)}>
        {renameTarget && <form className="modal-form" onSubmit={submitRename}>
          <label>Name<input value={renameTarget.name} onChange={event => setRenameTarget({ ...renameTarget, name: event.target.value })} required autoFocus /></label>
          {renameTarget.kind !== 'report' && <label>Description<textarea rows={3} value={renameTarget.description} onChange={event => setRenameTarget({ ...renameTarget, description: event.target.value })} /></label>}
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setRenameTarget(null)}>Cancel</button><button className="primary-button" type="submit">Save</button></div>
        </form>}
      </Modal>
      <Modal open={formModal} title="Create form" onClose={() => setFormModal(false)}>
        <form className="modal-form" onSubmit={createForm}>
          <label>Form name<input name="name" placeholder="e.g. Product entry" required /></label>
          <label>Description<textarea name="description" placeholder="Describe this form" rows={3} /></label>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setFormModal(false)}>Cancel</button><button className="primary-button" type="submit">Create form</button></div>
        </form>
      </Modal>

      <Modal open={entryModal} wide title={editingEntryId ? 'Edit entry' : 'New entry'} onClose={() => setEntryModal(false)}>
        <form className="modal-form" onSubmit={saveEntry}>
          <FormRenderer fields={entryFields} values={entryValues} errors={entryErrors} loadLookup={loadLookup}
            onChange={(key, value) => setEntryValues(current => ({ ...current, [key]: value }))} />
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setEntryModal(false)}>Cancel</button><button className="primary-button" type="submit">{editingEntryId ? 'Save changes' : 'Submit'}</button></div>
        </form>
      </Modal>
      <Modal open={previewOpen} wide title={`Preview: ${selectedForm?.name || 'Form'}`} onClose={() => setPreviewOpen(false)}>
        <div className="modal-form">
          <FormRenderer fields={designerFields} values={previewValues} loadLookup={loadLookup}
            onChange={(key, value) => setPreviewValues(current => ({ ...current, [key]: value }))} />
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setPreviewOpen(false)}>Close preview</button></div>
        </div>
      </Modal>

      {designerOpen && canBuild && (
        <div className="designer-overlay">
          <header className="designer-header">
            <div className="designer-title"><button className="icon-button" onClick={() => goApp()}><ChevronRight size={18} className="back-icon" /></button><div><p>{selectedApplication?.name}</p><h2>{selectedForm?.name || 'Form designer'}</h2></div>{selectedForm && <button className="icon-button" aria-label="Rename form" title="Rename form" onClick={() => setRenameTarget({ kind: 'form', id: selectedForm.id, name: selectedForm.name, description: selectedForm.description || '' })}><Pencil size={14} /></button>}</div>
            <div className="designer-actions"><button className="secondary-button" onClick={() => { setPreviewValues({}); setPreviewOpen(true) }}><Eye size={16} />Preview</button><button className="secondary-button" onClick={saveDraft}><Save size={16} />Save draft</button><button className="primary-button" onClick={publishForm}>Publish</button></div>
          </header>
          <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
            <div className="pane-tabs">{(['fields', 'canvas', 'settings'] as const).map(pane => <button key={pane} type="button" className={mobilePane === pane ? 'active' : ''} onClick={() => setMobilePane(pane)}>{pane === 'fields' ? 'Fields' : pane === 'canvas' ? `Form (${designerFields.length})` : 'Settings'}</button>)}</div>
            <div className={`designer-body pane-${mobilePane}`}>
              <aside className="field-palette"><div className="panel-heading"><h3>Add fields</h3><Settings2 size={16} /></div><div className="palette-search"><Search size={15} /><input placeholder="Search fields" value={paletteQuery} onChange={event => setPaletteQuery(event.target.value)} /></div><div className="palette-grid">{fieldPalette.filter(item => item.label.toLowerCase().includes(paletteQuery.toLowerCase())).map(item => <PaletteItem key={item.type} {...item} onAdd={addFieldOfType} />)}</div></aside>
              <CanvasDropZone>
                <div className="canvas-toolbar"><span>{designerFields.length} field{designerFields.length === 1 ? '' : 's'}</span><button><Menu size={16} /></button></div>
                {designerFields.length === 0 ? <div className="canvas-empty"><div className="drop-icon"><Plus size={22} /></div><h3>Build your form</h3><p>Drag fields from the left panel here</p></div> :
                  <SortableContext items={designerFields.map(field => field.id)} strategy={verticalListSortingStrategy}>
                    <div className="canvas-fields">{designerFields.map(field => <DesignerFieldCard key={field.id} field={field} selected={selectedFieldId === field.id}
                      onSelect={() => { setSelectedFieldId(field.id); setMobilePane('settings') }} onDelete={() => deleteField(field.id)} onDuplicate={() => duplicateField(field)} />)}</div>
                  </SortableContext>}
              </CanvasDropZone>
              <aside className="field-settings">
                <div className="panel-heading"><h3>Field settings</h3></div>
                {selectedField ? <div className="settings-form">
                  <label>Display label<input value={selectedField.label} onChange={event => updateSelected({ label: event.target.value })} /></label>
                  <label>Field name<input value={selectedField.key} onChange={event => updateSelected({ key: event.target.value.replace(/[^a-zA-Z0-9_]/g, '_') })} /></label>
                  <label>Placeholder<input value={String(selectedField.configuration.placeholder || '')} onChange={event => updateSelected({ configuration: { ...selectedField.configuration, placeholder: event.target.value } })} /></label>
                  <label>Field type<select value={selectedField.type} onChange={event => updateSelected({ type: event.target.value as FieldType })}>{fieldPalette.map(item => <option key={item.type} value={item.type}>{item.label}</option>)}</select></label>
                  <div className="toggle-row"><div><strong>Required</strong><span>Users must complete this field</span></div><input type="checkbox" checked={Boolean(selectedField.configuration.required)} onChange={event => updateSelected({ configuration: { ...selectedField.configuration, required: event.target.checked } })} /></div>
                  {(selectedField.type === 'SELECT' || selectedField.type === 'MULTI_SELECT') && (
                    <div className="options-editor">
                      <strong>Dropdown values</strong>
                      {optionsOf(selectedField).length === 0 && <span className="muted-note">No values yet</span>}
                      {(Array.isArray(selectedField.configuration.options) ? (selectedField.configuration.options as string[]) : []).map((option, index) => (
                        <div className="option-row" key={index}>
                          <input value={option} onChange={event => setOptions((selectedField.configuration.options as string[]).map((item, i) => i === index ? event.target.value : item))} />
                          <button type="button" className="icon-button" aria-label="Remove value" onClick={() => setOptions((selectedField.configuration.options as string[]).filter((_, i) => i !== index))}><Trash2 size={14} /></button>
                        </div>
                      ))}
                      <button type="button" className="secondary-button" onClick={() => setOptions([...(Array.isArray(selectedField.configuration.options) ? (selectedField.configuration.options as string[]) : []), `Option ${optionsOf(selectedField).length + 1}`])}><Plus size={14} />Add value</button>
                    </div>
                  )}
                  {selectedField.type === 'LOOKUP' && (
                    <div className="options-editor">
                      <strong>Use a field from another form</strong>
                      <label>Source form<select value={String(selectedField.configuration.sourceFormId || '')} onChange={event => {
                        const source = forms.find(form => form.id === event.target.value)
                        ensureLookupSchema(event.target.value)
                        updateSelected({ configuration: { ...selectedField.configuration, sourceFormId: event.target.value, sourceFormName: source?.name, sourceFieldKey: '', sourceFieldLabel: '' } })
                      }}><option value="">Select a form</option>{forms.filter(form => form.id !== formId).map(form => <option key={form.id} value={form.id}>{form.name}</option>)}</select></label>
                      <label>Source field<select value={String(selectedField.configuration.sourceFieldKey || '')} onChange={event => {
                        const source = (lookupSchemas[String(selectedField.configuration.sourceFormId)] || []).find(item => item.key === event.target.value)
                        updateSelected({ configuration: { ...selectedField.configuration, sourceFieldKey: event.target.value, sourceFieldLabel: source?.label } })
                      }}><option value="">Select a field</option>{(lookupSchemas[String(selectedField.configuration.sourceFormId)] || []).filter(item => item.type !== 'LOOKUP').map(item => <option key={item.id} value={item.key}>{item.label}</option>)}</select></label>
                      <div className="toggle-row"><div><strong>Allow multiple</strong><span>Pick more than one value</span></div><input type="checkbox" checked={Boolean(selectedField.configuration.multiple)} onChange={event => updateSelected({ configuration: { ...selectedField.configuration, multiple: event.target.checked } })} /></div>
                      <span className="muted-note">Choices come from the entries submitted to the source form.</span>
                    </div>
                  )}
                </div> : <div className="settings-empty"><Settings2 size={20} /><p>Select a field to configure it</p></div>}
              </aside>
            </div>
            <DragOverlay>{activeDrag ? <div className="drag-overlay-card"><GripVertical size={16} />{activeDrag.startsWith('palette-') ? 'Add field' : 'Move field'}</div> : null}</DragOverlay>
          </DndContext>
        </div>
      )}
    </main>
  )
}

function CanvasDropZone({ children }: { children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas-dropzone' })
  return <main ref={setNodeRef} className={`form-canvas ${isOver ? 'is-over' : ''}`}>{children}</main>
}

export default App
