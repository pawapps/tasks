import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Avatar from '../components/Avatar'

export default function NewTask(){
  const { id } = useParams()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState('medium')
  const [members, setMembers] = useState<any[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [me, setMe] = useState<any>(null)
  const navigate = useNavigate()

  useEffect(() => {
    async function load(){
      if (!id) return
      try {
        const [bRes, mRes] = await Promise.all([
          fetch(`http://localhost:4000/boards/${id}`, { credentials: 'include' }),
          fetch(`http://localhost:4000/auth/me`, { credentials: 'include' })
        ])
        if (bRes.ok){
          const b = await bRes.json()
          const list: any[] = []
          if (b.owner) list.push({ id: String(b.owner._id || b.owner.id || b.owner), name: b.owner.name, avatar: b.owner.avatar })
          if (b.shared && Array.isArray(b.shared)){
            for (const s of b.shared){
              const u = s.user
              if (u && (u._id || u.id)) list.push({ id: String(u._id || u.id), name: u.name, avatar: u.avatar })
            }
          }
          setMembers(list)
        }
        if (mRes.ok){
          const mm = await mRes.json()
          setMe(mm)
          setSelected([mm.id])
        }
      } catch (err) {
        // ignore
      }
    }
    load()
  }, [id])

  async function submit(e?: React.FormEvent){
    if (e) e.preventDefault()
    if (!id) return navigate('/boards')
    if (!title) return alert('Name required')
    const body: any = { title, description, priority }
    if (due) body.dueDate = due
    if (selected && selected.length) body.assignedTo = selected
    const res = await fetch(`http://localhost:4000/boards/${id}/tasks`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (res.ok) {
      navigate(`/boards/${id}`)
    } else {
      const d = await res.json(); alert(d.error || 'Failed')
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white dark:bg-slate-900 p-4 rounded shadow">
        <h3 className="text-lg font-semibold mb-3">New Task</h3>
        <form onSubmit={submit}>
          <div className="mb-2">
            <label className="block text-sm mb-1">Name *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" />
          </div>
          <div className="mb-2">
            <label className="block text-sm mb-1">Description</label>
            <input value={description} onChange={e => setDescription(e.target.value)} className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" />
          </div>
          <div className="mb-2">
            <label className="block text-sm mb-1">Priority</label>
            <select value={priority} onChange={e => setPriority(e.target.value)} className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100">
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="mb-2">
            <label className="block text-sm mb-1">Due date/time</label>
            <input type="datetime-local" value={due} onChange={e => setDue(e.target.value)} className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" />
          </div>
          <div className="mb-2">
            <label className="block text-sm mb-1">Assign to</label>
            <div className="space-y-1">
              {members.map(m => (
                <label key={m.id} className="flex items-center gap-2">
                  <input type="checkbox" checked={selected.includes(m.id)} onChange={() => {
                    const next = new Set(selected)
                    if (next.has(m.id)) next.delete(m.id)
                    else next.add(m.id)
                    setSelected(Array.from(next))
                  }} />
                  <div className="text-sm">{m.name || m.email}</div>
                </label>
              ))}
              {members.length === 0 && <div className="text-sm text-gray-600">No members</div>}
            </div>
          </div>
          <div className="flex gap-2">
            <button className="bg-indigo-600 text-white px-3 py-1 rounded" type="submit">Create Task</button>
            <button type="button" className="px-3 py-1 border rounded" onClick={() => navigate(`/boards/${id}`)}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  )
}
