import { useEffect, useState } from 'react'

export type FieldType = 'TEXT' | 'TEXTAREA' | 'NUMBER' | 'DATE' | 'DATETIME' | 'BOOLEAN' | 'SELECT' | 'MULTI_SELECT' | 'LOOKUP' | 'EMAIL' | 'PHONE' | 'URL' | 'FORMULA'
export type DesignerField = { id: string; key: string; label: string; type: FieldType; displayOrder: number; configuration: Record<string, unknown> }
export type Values = Record<string, unknown>

export function normalizeFields(schema: unknown): DesignerField[] {
  if (!Array.isArray(schema)) return []
  return schema.map((field: Record<string, unknown>, index: number) => ({
    id: String(field.id || `field-${index}-${Date.now()}`),
    key: String(field.key || `field_${index + 1}`),
    label: String(field.label || 'Untitled field'),
    type: String(field.type || 'TEXT') as FieldType,
    displayOrder: Number(field.displayOrder ?? index),
    configuration: (field.configuration as Record<string, unknown>) || {},
  }))
}

export function optionsOf(field: DesignerField): string[] {
  const options = field.configuration.options
  return Array.isArray(options) ? options.map(String).filter(Boolean) : []
}

export function isMulti(field: DesignerField) {
  return field.type === 'MULTI_SELECT' || (field.type === 'LOOKUP' && Boolean(field.configuration.multiple))
}

const isRealDate = (text: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const [y, m, d] = text.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Returns an error message for a single field value, or '' when it is valid. Mirrors the backend rules. */
export function validateField(field: DesignerField, value: unknown): string {
  if (field.type === 'FORMULA') return ''
  const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
  if (empty) return field.configuration.required ? `${field.label} is required` : ''
  const text = String(value).trim()
  switch (field.type) {
    case 'NUMBER': return Number.isFinite(Number(text)) ? '' : `${field.label} must be a valid number`
    case 'DATE': return isRealDate(text) ? '' : `${field.label} must be a valid date`
    case 'DATETIME': return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text) && isRealDate(text.slice(0, 10)) ? '' : `${field.label} must be a valid date and time`
    case 'EMAIL': return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text) ? '' : `${field.label} must be a valid email address`
    case 'PHONE': {
      const digits = text.replace(/\D/g, '').length
      return /^\+?[0-9\s().-]+$/.test(text) && digits >= 7 && digits <= 15 ? '' : `${field.label} must be a valid phone number (7-15 digits, optional leading +)`
    }
    case 'URL':
      try { const url = new URL(text); return url.protocol === 'http:' || url.protocol === 'https:' ? '' : `${field.label} must be a valid http(s) URL` }
      catch { return `${field.label} must be a valid http(s) URL` }
    default: return ''
  }
}

export function validateAll(fields: DesignerField[], values: Values): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const message = validateField(field, values[field.key])
    if (message) errors[field.key] = message
  }
  return errors
}

export function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return value === undefined || value === null ? '' : String(value)
}

const inputTypes: Partial<Record<FieldType, string>> = {
  TEXT: 'text', NUMBER: 'number', DATE: 'date', DATETIME: 'datetime-local', EMAIL: 'email', PHONE: 'tel', URL: 'url',
}

export function FieldInput({ field, value, onChange, choices, disabled }: {
  field: DesignerField; value: unknown; onChange: (value: unknown) => void; choices: string[]; disabled?: boolean
}) {
  const placeholder = (field.configuration.placeholder as string) || ''
  if (field.type === 'TEXTAREA') {
    return <textarea disabled={disabled} placeholder={placeholder} value={String(value ?? '')} onChange={event => onChange(event.target.value)} />
  }
  if (field.type === 'BOOLEAN') {
    return <label className="inline-check"><input type="checkbox" disabled={disabled} checked={Boolean(value)} onChange={event => onChange(event.target.checked)} /> {placeholder || 'Yes'}</label>
  }
  if (field.type === 'FORMULA') {
    return <div className="formula-preview">{value === undefined || value === '' ? 'Calculated when saved' : displayValue(value)}</div>
  }
  if (isMulti(field)) {
    const selected = Array.isArray(value) ? (value as unknown[]).map(String) : []
    if (choices.length === 0) return <div className="muted-note">{field.type === 'LOOKUP' ? 'No entries available in the source form' : 'No options configured'}</div>
    return (
      <div className="chip-group">
        {choices.map(choice => (
          <label key={choice} className={`chip ${selected.includes(choice) ? 'on' : ''}`}>
            <input type="checkbox" disabled={disabled} checked={selected.includes(choice)}
              onChange={event => onChange(event.target.checked ? [...selected, choice] : selected.filter(item => item !== choice))} />
            {choice}
          </label>
        ))}
      </div>
    )
  }
  if (field.type === 'SELECT' || field.type === 'LOOKUP') {
    return (
      <select disabled={disabled} value={String(value ?? '')} onChange={event => onChange(event.target.value)}>
        <option value="">Select an option</option>
        {choices.map(choice => <option key={choice} value={choice}>{choice}</option>)}
      </select>
    )
  }
  return (
    <input type={inputTypes[field.type] || 'text'} disabled={disabled} placeholder={placeholder} value={String(value ?? '')}
      inputMode={field.type === 'PHONE' ? 'tel' : undefined} maxLength={field.type === 'PHONE' ? 20 : undefined}
      max={field.type === 'DATE' ? '9999-12-31' : field.type === 'DATETIME' ? '9999-12-31T23:59' : undefined}
      onChange={event => onChange(field.type === 'NUMBER' && event.target.value !== '' ? Number(event.target.value) : event.target.value)} />
  )
}

export function FormRenderer({ fields, values, onChange, loadLookup, errors }: {
  fields: DesignerField[]; values: Values; onChange: (key: string, value: unknown) => void
  loadLookup: (field: DesignerField) => Promise<string[]>; errors?: Record<string, string>
}) {
  const [lookups, setLookups] = useState<Record<string, string[]>>({})
  const signature = fields.filter(field => field.type === 'LOOKUP')
    .map(field => `${field.id}:${field.configuration.sourceFormId}:${field.configuration.sourceFieldKey}`).join('|')

  useEffect(() => {
    fields.filter(field => field.type === 'LOOKUP').forEach(field => {
      loadLookup(field).then(options => setLookups(current => ({ ...current, [field.id]: options }))).catch(() => undefined)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  if (fields.length === 0) return <div className="muted-note">This form has no fields yet.</div>
  return (
    <div className="render-form">
      {fields.map(field => (
        <div key={field.id} className="render-field">
          <label>{field.label}{Boolean(field.configuration.required) && <span className="req"> *</span>}</label>
          <FieldInput field={field} value={values[field.key]} onChange={value => onChange(field.key, value)}
            choices={field.type === 'LOOKUP' ? lookups[field.id] || [] : optionsOf(field)} />
          {errors?.[field.key] && <small className="field-error">{errors[field.key]}</small>}
        </div>
      ))}
    </div>
  )
}
