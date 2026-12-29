import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Layers3, CheckCircle2 } from 'lucide-react'
import { ApiError, api } from './api'
import { FormRenderer, normalizeFields, validateAll } from './FormRenderer'
import type { DesignerField, Values } from './FormRenderer'

export default function PublicForm() {
  const { formId = '' } = useParams()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [fields, setFields] = useState<DesignerField[]>([])
  const [values, setValues] = useState<Values>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'done'>('loading')
  const [message, setMessage] = useState('')

  useEffect(() => {
    api(`/api/v1/public/forms/${formId}`)
      .then(form => {
        setName(form.name)
        setDescription(form.description || '')
        setFields(normalizeFields(form.fields))
        setStatus('ready')
      })
      .catch(() => setStatus('missing'))
  }, [formId])

  async function loadLookup(field: DesignerField): Promise<string[]> {
    return api(`/api/v1/public/forms/${formId}/lookups/${field.key}`)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = validateAll(fields, values)
    setErrors(next)
    setMessage('')
    if (Object.keys(next).length) return
    try {
      await api(`/api/v1/public/forms/${formId}/entries`, { method: 'POST', body: JSON.stringify({ payload: values }) })
      setStatus('done')
    } catch (ex) {
      if (ex instanceof ApiError) setErrors(ex.fieldErrors)
      setMessage(ex instanceof Error ? ex.message : 'Unable to submit')
    }
  }

  return (
    <main className="public-shell">
      <div className="public-brand"><div className="brand-mark"><Layers3 size={20} /></div><span>Buildly</span></div>
      <div className="public-card">
        {status === 'loading' && <p className="muted-note">Loading form…</p>}
        {status === 'missing' && <><h1>Form not available</h1><p className="muted-note">This form does not exist or has not been published yet.</p></>}
        {status === 'done' && (
          <div className="public-done">
            <CheckCircle2 size={42} />
            <h1>Thank you!</h1>
            <p>Your response to “{name}” has been recorded.</p>
            <button className="secondary-button" onClick={() => { setValues({}); setStatus('ready') }}>Submit another response</button>
          </div>
        )}
        {status === 'ready' && (
          <form onSubmit={submit} className="public-form">
            <h1>{name}</h1>
            {description && <p className="muted-note">{description}</p>}
            <FormRenderer fields={fields} values={values} errors={errors} loadLookup={loadLookup}
              onChange={(key, value) => setValues(current => ({ ...current, [key]: value }))} />
            {message && <p className="error">{message}</p>}
            <button className="primary-button" type="submit">Submit</button>
          </form>
        )}
      </div>
    </main>
  )
}
