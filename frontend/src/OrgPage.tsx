import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { api } from './api'

export type Role = 'VIEWER' | 'EDITOR' | 'BUILDER' | 'ORG_ADMIN'
export type Membership = { organizationId: string; organizationName: string; role: Role }
type Member = { userId: string; username: string; email: string; displayName: string; role: Role }

export const roleLabels: Record<Role, string> = {
  ORG_ADMIN: 'Org Admin', BUILDER: 'Builder', EDITOR: 'Editor', VIEWER: 'Viewer',
}
const roles: Role[] = ['ORG_ADMIN', 'BUILDER', 'EDITOR', 'VIEWER']
const rank: Record<Role, number> = { VIEWER: 0, EDITOR: 1, BUILDER: 2, ORG_ADMIN: 3 }
export const atLeast = (role: Role | undefined, minimum: Role) => !!role && rank[role] >= rank[minimum]

export function OrgPage({ memberships, currentOrgId, currentUserId, onSelectOrg, onChanged, onError, onMessage }: {
  memberships: Membership[]; currentOrgId: string; currentUserId: string
  onSelectOrg: (id: string) => void; onChanged: () => Promise<void> | void
  onError: (message: string) => void; onMessage: (message: string) => void
}) {
  const current = memberships.find(m => m.organizationId === currentOrgId)
  const isAdmin = current?.role === 'ORG_ADMIN'
  const [members, setMembers] = useState<Member[]>([])
  const [name, setName] = useState('')

  useEffect(() => { setName(current?.organizationName ?? '') }, [current?.organizationName, currentOrgId])

  function load() {
    if (!currentOrgId) return
    api(`/api/v1/organizations/${currentOrgId}/members`).then(setMembers).catch(ex => onError(ex.message))
  }
  useEffect(load, [currentOrgId])

  const run = async (action: () => Promise<unknown>, success: string) => {
    try { await action(); onMessage(success); await onChanged(); load() }
    catch (ex) { onError(ex instanceof Error ? ex.message : 'Request failed') }
  }

  function createOrg(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const orgName = String(new FormData(form).get('name'))
    run(async () => {
      const org = await api('/api/v1/organizations', { method: 'POST', body: JSON.stringify({ name: orgName }) })
      form.reset()
      onSelectOrg(org.id)
    }, 'Organization created')
  }

  function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const body: Record<string, string> = {}
    data.forEach((value, key) => { if (value !== '') body[key] = String(value) })
    run(async () => {
      await api(`/api/v1/organizations/${currentOrgId}/members`, { method: 'POST', body: JSON.stringify(body) })
      form.reset()
    }, 'User added')
  }

  return (
    <>
      <div className="page-heading"><div><p>Administration</p><h1>Organization</h1></div></div>

      <section className="panel-card">
        <h3>Your organizations</h3>
        <div className="org-list">
          {memberships.map(m => (
            <button key={m.organizationId} className={`org-chip ${m.organizationId === currentOrgId ? 'active' : ''}`} onClick={() => onSelectOrg(m.organizationId)}>
              {m.organizationName}<span>{roleLabels[m.role]}</span>
            </button>))}
        </div>
        <form className="inline-form" onSubmit={createOrg}>
          <input name="name" placeholder="New organization name" required />
          <button className="secondary-button" type="submit"><Plus size={15} />Create organization</button>
        </form>
      </section>

      {current && (
        <section className="panel-card">
          <h3>{current.organizationName} <small>You are {roleLabels[current.role]}</small></h3>
          {isAdmin && (
            <form className="inline-form" onSubmit={event => { event.preventDefault(); run(() => api(`/api/v1/organizations/${currentOrgId}`, { method: 'PUT', body: JSON.stringify({ name }) }), 'Organization renamed') }}>
              <input value={name} onChange={event => setName(event.target.value)} required />
              <button className="secondary-button" type="submit">Rename</button>
            </form>)}

          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>User</th><th>Email</th><th>Role</th><th /></tr></thead>
            <tbody>{members.map(member => (
              <tr key={member.userId}>
                <td>{member.displayName || member.username}<br /><small>@{member.username}{member.userId === currentUserId ? ' (you)' : ''}</small></td>
                <td>{member.email}</td>
                <td>{isAdmin
                  ? <select value={member.role} onChange={event => run(() => api(`/api/v1/organizations/${currentOrgId}/members/${member.userId}`, { method: 'PUT', body: JSON.stringify({ role: event.target.value }) }), 'Role updated')}>
                    {roles.map(role => <option key={role} value={role}>{roleLabels[role]}</option>)}</select>
                  : roleLabels[member.role]}</td>
                <td className="row-actions">{isAdmin && <button className="icon-button" aria-label="Remove user" onClick={() => { if (confirm(`Remove ${member.username} from this organization?`)) run(() => api(`/api/v1/organizations/${currentOrgId}/members/${member.userId}`, { method: 'DELETE' }), 'User removed') }}><Trash2 size={15} /></button>}</td>
              </tr>))}</tbody></table></div>

          {isAdmin && (
            <form className="add-user-form" onSubmit={addMember}>
              <h4>Add user</h4>
              <p className="muted-note">Enter the username of an existing user to share this organization with them. For a new user, also fill in email and password.</p>
              <div className="add-user-grid">
                <input name="username" placeholder="Username" required />
                <input name="displayName" placeholder="Display name (new user)" />
                <input name="email" type="email" placeholder="Email (new user)" />
                <input name="password" type="password" minLength={8} placeholder="Password (new user)" />
                <select name="role" defaultValue="VIEWER">{roles.map(role => <option key={role} value={role}>{roleLabels[role]}</option>)}</select>
                <button className="primary-button" type="submit"><Plus size={15} />Add user</button>
              </div>
            </form>)}
        </section>)}
    </>
  )
}
