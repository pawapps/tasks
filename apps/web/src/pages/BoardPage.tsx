import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Avatar from '../components/Avatar'

const PRIORITY_DOT: Record<string, string> = { high: 'bg-red-500', medium: 'bg-amber-400', low: 'bg-slate-300 dark:bg-slate-600' }
const PRIORITY_LABEL: Record<string, string> = { high: 'High', medium: 'Medium', low: 'Low' }

function urgencyScore(t: any): number {
  const now = Date.now()
  const due = t.dueDate ? new Date(t.dueDate).getTime() : Infinity
  const overdue = due < now ? -1e15 : 0
  const priorityScore = t.priority === 'high' ? -1e12 : t.priority === 'medium' ? -1e9 : 0
  return overdue + priorityScore + (due === Infinity ? 1e15 : due)
}

function DueBadge({ dueDate }: { dueDate?: string }){
  if (!dueDate) return null
  const now = Date.now()
  const due = new Date(dueDate).getTime()
  const diff = due - now
  const days = Math.ceil(diff / 86400000)
  if (diff < 0) return <span className="text-xs font-semibold text-red-600 dark:text-red-400">Overdue</span>
  if (days === 0) return <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Due today</span>
  if (days <= 2) return <span className="text-xs font-semibold text-amber-500 dark:text-amber-300">Due in {days}d</span>
  return <span className="text-xs text-gray-400 dark:text-gray-500">{new Date(dueDate).toLocaleDateString()}</span>
}

export default function BoardPage(){
  const { id } = useParams()
  const [board, setBoard] = useState<any>(null)
  const [tasks, setTasks] = useState<any[]>([])
  const [groupedCompleted, setGroupedCompleted] = useState<any | null>(null)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [members, setMembers] = useState<any[]>([])
  const [me, setMe] = useState<any>(null)
  const [shared, setShared] = useState<any[]>([])
  const [friends, setFriends] = useState<any[]>([])
  const [addFriendId, setAddFriendId] = useState<string>('')
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null)
  const [detailTask, setDetailTask] = useState<any>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editDue, setEditDue] = useState('')
  const [editSelected, setEditSelected] = useState<string[]>([])
  const [editPriority, setEditPriority] = useState<string>('medium')
  const [allTasks, setAllTasks] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [sortField, setSortField] = useState<'urgency'|'priority'|'dueDate'|'createdAt'>('urgency')
  const [sortDir, setSortDir] = useState<'asc'|'desc'>('asc')
  const navigate = useNavigate()

  // Completed group collapse state â€” default only today expanded
  const today = new Date()
  const todayY = today.getFullYear().toString()
  const todayM = (today.getMonth() + 1).toString().padStart(2, '0')
  const todayD = today.getDate().toString().padStart(2, '0')
  const [expandedYears, setExpandedYears] = useState<Set<string>>(new Set([todayY]))
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set([`${todayY}-${todayM}`]))
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set([`${todayY}-${todayM}-${todayD}`]))

  function toggleSet<T>(set: Set<T>, setter: (s: Set<T>) => void, key: T){
    const next = new Set(set)
    if (next.has(key)) next.delete(key); else next.add(key)
    setter(next)
  }

  async function load(){
    if (!id) return
    const res = await fetch(`http://localhost:4000/boards/${id}`, { credentials: 'include' })
    if (!res.ok) return navigate('/boards')
    const data = await res.json()
    setBoard(data)
    setTitle(data.title || '')
    setDescription(data.description || '')
    const list: any[] = []
    if (data.owner) list.push({ id: String(data.owner._id || data.owner.id || data.owner), name: data.owner.name, avatar: data.owner.avatar })
    if (data.shared) for (const s of data.shared){ const u = s.user; if (u?._id || u?.id) list.push({ id: String(u._id || u.id), name: u.name, avatar: u.avatar }) }
    setMembers(list)
    setShared(data.shared || [])
    try { const r = await fetch('http://localhost:4000/auth/me', { credentials: 'include' }); if (r.ok) setMe(await r.json()) } catch {}
    try { const r = await fetch('http://localhost:4000/friends', { credentials: 'include' }); if (r.ok){ const d = await r.json(); setFriends(Array.isArray(d) ? d : (d.friends || [])) } } catch {}
    const tRes = await fetch(`http://localhost:4000/boards/${id}/tasks`, { credentials: 'include' })
    if (tRes.ok){ const all = await tRes.json(); setAllTasks(all); setTasks(all.filter((t: any) => !t.completed)) }
    const cRes = await fetch(`http://localhost:4000/boards/${id}/completed`, { credentials: 'include' })
    if (cRes.ok) setGroupedCompleted(await cRes.json())
  }

  useEffect(() => { load() }, [id])

  const boardOwnerId = board?.owner?._id || board?.owner?.id || board?.owner
  const isOwner = me && boardOwnerId && me.id === String(boardOwnerId)
  const mySharedEntry = shared.find((s: any) => String(s.user?._id || s.user?.id || s.user) === me?.id)
  const canEditBoard = isOwner || (mySharedEntry?.admin ?? false)
  function canEditTask(task: any): boolean {
    if (!me) return false
    if (isOwner || mySharedEntry?.admin) return true
    return String(task.owner?._id || task.owner?.id || task.owner) === me.id
  }
  function canCompleteTask(task: any): boolean {
    if (!me) return false
    if (canEditTask(task)) return true
    return (task.assignedTo || []).some((a: any) => String(a._id || a.id || a) === me.id)
  }

  async function saveBoard(){
    if (!id) return
    const payload: any = { title, description }
    if (isOwner) payload.shared = shared.map(s => ({ user: s.user._id || s.user.id || s.user, admin: !!s.admin, canAddTasks: s.canAddTasks !== undefined ? !!s.canAddTasks : true }))
    const res = await fetch(`http://localhost:4000/boards/${id}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    if (res.ok){ setEditing(false); load() } else { const d = await res.json(); alert(d.error || 'Failed') }
  }

  function toggleSharedProp(userId: string, prop: 'admin' | 'canAddTasks'){
    setShared(s => s.map((e: any) => {
      const uid = e.user && (e.user._id || e.user.id || e.user)
      return uid === userId ? { ...e, [prop]: !e[prop] } : e
    }))
  }
  function removeShared(userId: string){ setShared(s => s.filter((e: any) => (e.user?._id || e.user?.id || e.user) !== userId)) }
  function addShared(){
    if (!addFriendId) return
    if (shared.find((e: any) => (e.user?._id || e.user?.id || e.user) === addFriendId)) return
    const friend = friends.find((f: any) => (f._id || f.id) === addFriendId)
    setShared(s => [...s, { user: friend ? (friend._id || friend.id) : addFriendId, admin: false, canAddTasks: true }])
    setAddFriendId('')
  }

  function toLocalDateTimeInput(iso?: string){
    if (!iso) return ''
    const d = new Date(iso)
    const p = (n: number) => n.toString().padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
  }

  function startEdit(t: any){
    setEditingId(t._id); setEditTitle(t.title || ''); setEditDesc(t.description || ''); setEditDue(t.dueDate ? toLocalDateTimeInput(t.dueDate) : ''); setMenuOpenId(null)
    setEditSelected(t.assignedTo?.map((a: any) => a._id || a.id || a) || [])
    setEditPriority(t.priority || 'medium')
  }
  function cancelEdit(){ setEditingId(null); setEditTitle(''); setEditDesc(''); setEditDue(''); setEditSelected([]); setEditPriority('medium') }

  async function saveEdit(taskId: string){
    if (!id) return
    const res = await fetch(`http://localhost:4000/boards/${id}/tasks/${taskId}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: editTitle, description: editDesc, dueDate: editDue || null, assignedTo: editSelected, priority: editPriority }) })
    if (res.ok){ cancelEdit(); load() } else { const d = await res.json(); alert(d.error || 'Failed') }
  }

  async function toggleComplete(taskId: string, completed: boolean){
    if (!id) return
    await fetch(`http://localhost:4000/boards/${id}/tasks/${taskId}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ completed: !completed }) })
    load(); setMenuOpenId(null)
  }

  async function deleteTask(taskId: string){
    if (!id) return
    if (!confirm('Delete task?')) return
    await fetch(`http://localhost:4000/boards/${id}/tasks/${taskId}`, { method: 'DELETE', credentials: 'include' })
    load(); setMenuOpenId(null)
  }

  async function openDetails(taskId: string){
    if (!id) return
    setMenuOpenId(null)
    const res = await fetch(`http://localhost:4000/boards/${id}/tasks/${taskId}/details`, { credentials: 'include' })
    if (res.ok) setDetailTask(await res.json()); else alert('Failed to load details')
  }

  const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 }

  function applySort(list: any[]): any[] {
    return [...list].sort((a, b) => {
      let cmp = 0
      if (sortField === 'urgency') {
        cmp = urgencyScore(a) - urgencyScore(b)
      } else if (sortField === 'priority') {
        cmp = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1)
        if (cmp === 0) cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      } else if (sortField === 'dueDate') {
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity
        cmp = da === Infinity && db === Infinity
          ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          : da - db
      } else if (sortField === 'createdAt') {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      }
      return sortDir === 'desc' ? -cmp : cmp
    })
  }

  const sorted = applySort(tasks)

  const searchResults = searchQuery.trim()
    ? (() => {
        const q = searchQuery.toLowerCase()
        const matched = allTasks.filter(t =>
          t.title?.toLowerCase().includes(q) ||
          t.description?.toLowerCase().includes(q)
        )
        const active = applySort(matched.filter(t => !t.completed))
        const completed = matched.filter(t => t.completed)
        return [...active, ...completed]
      })()
    : null

  function TaskCard({ t }: { t: any }){
    const overdue = t.dueDate && new Date(t.dueDate).getTime() < Date.now()
    const borderColor = overdue ? 'border-l-red-500' : t.priority === 'high' ? 'border-l-amber-400' : 'border-l-transparent'
    return (
      <div className={`rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 border-l-4 ${borderColor}`}>
        {editingId === t._id ? (
          <div className="p-3 space-y-2">
            <input className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100" value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="Title" />
            <input className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100" value={editDesc} onChange={e => setEditDesc(e.target.value)} placeholder="Description" />
            <input type="datetime-local" className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100" value={editDue} onChange={e => setEditDue(e.target.value)} />
            <select className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100" value={editPriority} onChange={e => setEditPriority(e.target.value)}>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
            <div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Assign to</div>
              <div className="space-y-1">
                {members.map(m => (
                  <label key={m.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={editSelected.includes(m.id)} onChange={() => {
                      const next = new Set(editSelected); if (next.has(m.id)) next.delete(m.id); else next.add(m.id); setEditSelected(Array.from(next))
                    }} />
                    <Avatar user={m} size={5} />
                    <span className="text-sm">{m.name || m.email}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button className="flex-1 bg-indigo-600 text-white rounded-lg py-2 text-sm font-medium" onClick={() => saveEdit(t._id)}>Save</button>
              <button className="flex-1 border rounded-lg py-2 text-sm" onClick={cancelEdit}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 p-3">
            {/* Always reserve circle slot for alignment */}
            {canCompleteTask(t) ? (
              <button
                onClick={() => toggleComplete(t._id, false)}
                className="mt-0.5 w-5 h-5 rounded-full border-2 border-gray-300 dark:border-slate-500 shrink-0 hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors"
                aria-label="Mark complete"
              />
            ) : (
              <div className="mt-0.5 w-5 h-5 shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className="font-medium text-gray-900 dark:text-gray-100">{t.title}</div>
              {t.description && <div className="text-sm text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">{t.description}</div>}
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                  <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_DOT[t.priority] || 'bg-slate-300'}`} />
                  {PRIORITY_LABEL[t.priority]}
                </span>
                {t.dueDate && <span className="text-gray-300 dark:text-slate-600">{' \u00B7 '}</span>}
                <DueBadge dueDate={t.dueDate} />
                {t.assignedTo?.length > 0 && (
                  <span className="flex items-center gap-0.5 ml-auto">
                    {t.assignedTo.slice(0, 3).map((a: any) => <Avatar key={a._id || a.id} user={a} size={5} />)}
                    {t.assignedTo.length > 3 && <span className="text-xs text-gray-400">+{t.assignedTo.length - 3}</span>}
                  </span>
                )}
              </div>
            </div>
            {/* Context menu */}
            <div className="relative shrink-0">
              <button className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700" onClick={() => setMenuOpenId(menuOpenId === t._id ? null : t._id)}>
                <svg className="w-5 h-5 text-gray-400" viewBox="0 0 20 20" fill="currentColor"><circle cx="10" cy="4" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="10" cy="16" r="1.5"/></svg>
              </button>
              {menuOpenId === t._id && (
                <div className="absolute right-0 mt-1 w-44 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl shadow-lg z-[60] overflow-hidden">
                  <button className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 dark:hover:bg-slate-700" onClick={() => openDetails(t._id)}>View details</button>
                  {canEditTask(t) && <button className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 dark:hover:bg-slate-700" onClick={() => startEdit(t)}>Edit</button>}
                  {canCompleteTask(t) && <button className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 dark:hover:bg-slate-700" onClick={() => toggleComplete(t._id, false)}>Mark complete</button>}
                  {canEditTask(t) && <button className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" onClick={() => deleteTask(t._id)}>Delete</button>}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pb-28">

      {/* Board header */}
      <div className="pt-6 pb-4 flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <button className="text-xs text-gray-500 dark:text-gray-400 mb-1 flex items-center gap-1" onClick={() => navigate('/boards')}>
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7"/></svg>
            Boards
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{board?.title || 'â€¦'}</h1>
          {board?.description && <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{board.description}</p>}
        </div>
        {canEditBoard && (
          <button onClick={() => setEditing(e => !e)} className="shrink-0 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700" aria-label="Board settings">
            <svg className="w-5 h-5 text-gray-500 dark:text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
          </button>
        )}
      </div>

      {/* Board settings panel */}
      {editing && (
        <div className="mb-4 rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 p-4 space-y-3">
          <div className="font-semibold text-gray-900 dark:text-gray-100">Board settings</div>
          <input value={title} onChange={e => setTitle(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100" placeholder="Title" />
          <input value={description} onChange={e => setDescription(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100" placeholder="Description" />
          {isOwner && (
            <div className="border-t pt-3">
              <div className="font-medium text-sm mb-2">Shared members</div>
              <div className="space-y-2">
                {shared.map((s: any) => {
                  const u = s.user?._id || s.user?.id || s.user
                  const name = s.user?.name || s.user?.email || String(u)
                  return (
                    <div key={u} className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-4">
                        <span>{name}</span>
                        <label className="flex items-center gap-1"><input type="checkbox" checked={!!s.admin} onChange={() => toggleSharedProp(u, 'admin')} /> Admin</label>
                        <label className="flex items-center gap-1"><input type="checkbox" checked={!!s.canAddTasks} onChange={() => toggleSharedProp(u, 'canAddTasks')} /> Add tasks</label>
                      </div>
                      <button className="text-red-600 text-xs" onClick={() => removeShared(u)}>Remove</button>
                    </div>
                  )
                })}
              </div>
              <div className="flex gap-2 mt-2">
                <select value={addFriendId} onChange={e => setAddFriendId(e.target.value)} className="flex-1 border rounded-lg px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">
                  <option value="">Add friendâ€¦</option>
                  {friends.map((f: any) => <option key={f._id || f.id} value={f._id || f.id}>{f.name || f.email}</option>)}
                </select>
                <button className="px-3 py-2 border rounded-lg text-sm" onClick={addShared}>Add</button>
              </div>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button className="flex-1 bg-indigo-600 text-white rounded-lg py-2 text-sm font-medium" onClick={saveBoard}>Save</button>
            <button className="flex-1 border rounded-lg py-2 text-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* Search + sort controls */}
      <div className="mb-3 space-y-2">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="8"/><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35"/></svg>
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search tasks…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400"
          />
          {searchQuery && (
            <button className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600" onClick={() => setSearchQuery('')}>&times;</button>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-gray-400 shrink-0">Sort:</span>
          {(['urgency','priority','dueDate','createdAt'] as const).map(f => (
            <button key={f}
              onClick={() => { if (sortField === f) setSortDir(d => d === 'asc' ? 'desc' : 'asc'); else { setSortField(f); setSortDir('asc') } }}
              className={`px-2 py-1 rounded-lg border transition-colors ${sortField === f ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-gray-400'}`}>
              {f === 'urgency' ? 'Urgency' : f === 'priority' ? 'Priority' : f === 'dueDate' ? 'Due date' : 'Created'}
              {sortField === f && <span className="ml-1">{sortDir === 'asc' ? '\u25B2' : '\u25BC'}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Active tasks — or search results */}
      <section>
        {searchQuery.trim() ? (
          <>
            <div className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide mb-2">
              {searchResults!.length} result{searchResults!.length !== 1 ? 's' : ''} for &ldquo;{searchQuery}&rdquo;
            </div>
            {searchResults!.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-gray-200 dark:border-slate-700 p-8 text-center text-sm text-gray-400 dark:text-gray-500">No matching tasks</div>
            ) : (
              <div className="space-y-2">
                {searchResults!.map(t => (
                  <div key={t._id} className={t.completed ? 'opacity-60' : ''}>
                    <TaskCard t={t} />
                    {t.completed && <div className="text-xs text-gray-400 dark:text-gray-500 px-2 mt-0.5">Completed {t.completedAt ? new Date(t.completedAt).toLocaleDateString() : ''}</div>}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide mb-2">
              {sorted.length} active {sorted.length === 1 ? 'task' : 'tasks'}
            </div>
            {sorted.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-gray-200 dark:border-slate-700 p-8 text-center text-sm text-gray-400 dark:text-gray-500">
                No active tasks — add one below &darr;
              </div>
            ) : (
              <div className="space-y-2">
                {sorted.map(t => <TaskCard key={t._id} t={t} />)}
              </div>
            )}
          </>
        )}
      </section>

      {/* Completed tasks */}
      <section className="mt-6">
        <div className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide mb-2">Completed</div>
        {!groupedCompleted || !groupedCompleted.years?.length ? (
          <div className="text-sm text-gray-400 dark:text-gray-500">No completed tasks</div>
        ) : (
          <div className="space-y-2">
            {groupedCompleted.years.map((y: any) => {
              const yearOpen = expandedYears.has(y.year)
              return (
                <div key={y.year} className="rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 overflow-hidden">
                  <button className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700" onClick={() => toggleSet(expandedYears, setExpandedYears, y.year)}>
                    {y.year} <span className="text-gray-400">({y.total}) {yearOpen ? '\u25B2' : '\u25BC'}</span>
                  </button>
                  {yearOpen && y.months.map((m: any) => {
                    const monthKey = `${y.year}-${m.month}`
                    const monthOpen = expandedMonths.has(monthKey)
                    return (
                      <div key={m.month} className="border-t border-gray-100 dark:border-slate-700">
                        <button className="w-full flex items-center justify-between px-6 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-700" onClick={() => toggleSet(expandedMonths, setExpandedMonths, monthKey)}>
                          {m.monthName} <span className="text-gray-400">({m.total}) {monthOpen ? '\u25B2' : '\u25BC'}</span>
                        </button>
                        {monthOpen && m.days.map((d: any) => {
                          const dayKey = `${y.year}-${m.month}-${d.day}`
                          const dayOpen = expandedDays.has(dayKey)
                          const dt = new Date(parseInt(y.year), parseInt(m.month) - 1, parseInt(d.day))
                          return (
                            <div key={d.day} className="border-t border-gray-100 dark:border-slate-700">
                              <button className="w-full flex items-center justify-between px-8 py-2 text-xs text-gray-500 dark:text-gray-500 hover:bg-gray-50 dark:hover:bg-slate-700" onClick={() => toggleSet(expandedDays, setExpandedDays, dayKey)}>
                                {dt.toLocaleDateString()} <span>({d.tasks.length}) {dayOpen ? '\u25B2' : '\u25BC'}</span>
                              </button>
                              {dayOpen && (
                                <div className="divide-y divide-gray-100 dark:divide-slate-700">
                                  {d.tasks.map((t: any) => (
                                    <div key={t._id} className="flex items-start gap-3 px-4 py-3">
                                      {/* Undo complete — only shown when authorized */}
                                      {canCompleteTask(t) ? (
                                        <button onClick={() => toggleComplete(t._id, true)} className="mt-0.5 w-5 h-5 rounded-full border-2 border-indigo-400 bg-indigo-100 dark:bg-indigo-900/40 shrink-0 flex items-center justify-center" aria-label="Mark incomplete">
                                          <svg className="w-3 h-3 text-indigo-600 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                                        </button>
                                      ) : (
                                        <div className="mt-0.5 w-5 h-5 shrink-0" />
                                      )}
                                      <div className="flex-1 min-w-0">
                                        <div className="text-sm font-medium text-gray-700 dark:text-gray-300">{t.title}</div>
                                        {t.description && <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{t.description}</div>}
                                        <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 flex items-center gap-1">by {t.owner && <Avatar user={t.owner} size={4} />}{t.owner?.name || t.owner?.email || 'Unknown'}</div>
                                        {t.assignedTo?.length > 0 && (
                                          <div className="flex items-center gap-1 mt-1">{t.assignedTo.map((a: any) => <Avatar key={a._id || a.id} user={a} size={4} />)}</div>
                                        )}
                                      </div>
                                      <div className="flex gap-2 shrink-0">
                                        <button className="text-xs text-gray-500" onClick={() => openDetails(t._id)}>Details</button>
                                        {canEditTask(t) && <button className="text-xs text-gray-500" onClick={() => startEdit(t)}>Edit</button>}
                                        {canEditTask(t) && <button className="text-xs text-red-500" onClick={() => deleteTask(t._id)}>Delete</button>}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Sticky add task button */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/80 dark:bg-slate-900/80 backdrop-blur border-t border-gray-200 dark:border-slate-700">
        <div className="max-w-2xl mx-auto">
          <button
            onClick={() => navigate(`/boards/${id}/tasks/new`)}
            className="w-full bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold rounded-xl py-3 transition-colors"
          >
            + Add task
          </button>
        </div>
      </div>

      {/* Task details modal */}
      {detailTask && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 p-4" onClick={() => setDetailTask(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-lg p-5 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-4">
              <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 pr-4">{detailTask.title}</h2>
              <button className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xl" onClick={() => setDetailTask(null)}>&times;</button>
            </div>
            <div className="space-y-3 text-sm">
              {detailTask.description && <div><span className="font-medium text-gray-700 dark:text-gray-300">Description:</span> <span className="text-gray-600 dark:text-gray-400">{detailTask.description}</span></div>}
              <div className="flex gap-4">
                <div><span className="font-medium text-gray-700 dark:text-gray-300">Status:</span> <span className="text-gray-600 dark:text-gray-400">{detailTask.completed ? 'Completed' : 'Active'}</span></div>
                <div><span className="font-medium text-gray-700 dark:text-gray-300">Priority:</span> <span className="text-gray-600 dark:text-gray-400 capitalize">{detailTask.priority}</span></div>
              </div>
              <div className="flex items-center gap-1"><span className="font-medium text-gray-700 dark:text-gray-300">Created by:</span>{detailTask.owner && <Avatar user={detailTask.owner} size={5} />}<span className="text-gray-600 dark:text-gray-400">{detailTask.owner?.name || detailTask.owner?.email || 'Unknown'}</span></div>
              <div><span className="font-medium text-gray-700 dark:text-gray-300">Created:</span> <span className="text-gray-600 dark:text-gray-400">{new Date(detailTask.createdAt).toLocaleString()}</span></div>
              {detailTask.dueDate && <div><span className="font-medium text-gray-700 dark:text-gray-300">Due:</span> <span className="text-gray-600 dark:text-gray-400">{new Date(detailTask.dueDate).toLocaleString()}</span></div>}
              {detailTask.completedAt && <div><span className="font-medium text-gray-700 dark:text-gray-300">Completed:</span> <span className="text-gray-600 dark:text-gray-400">{new Date(detailTask.completedAt).toLocaleString()}</span></div>}
              {detailTask.assignedTo?.length > 0 && (
                <div>
                  <div className="font-medium text-gray-700 dark:text-gray-300 mb-1">Assigned to</div>
                  <div className="flex flex-wrap gap-2">
                    {detailTask.assignedTo.map((a: any) => (
                      <div key={a._id || a.id} className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
                        <Avatar user={a} size={5} />
                        {a.name || a.email}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {detailTask.history?.length > 0 && (
                <div className="border-t pt-3 mt-2">
                  <div className="font-medium text-gray-700 dark:text-gray-300 mb-2">Change log</div>
                  <div className="space-y-2">
                    {[...detailTask.history].reverse().map((h: any, i: number) => {
                      const isUserList = (v: any) => Array.isArray(v) && v.every((x: any) => x?.id)
                      const renderUsers = (users: any[]) => users.length === 0
                        ? <span className="italic text-gray-400">none</span>
                        : <span className="inline-flex flex-wrap gap-1">{users.map((u: any) => <span key={u.id} className="inline-flex items-center gap-1"><Avatar user={u} size={4} />{u.name || u.email}</span>)}</span>
                      const fieldLabel: Record<string, string> = { dueDate: 'due date', assignedTo: 'assigned to' }
                      return (
                        <div key={i} className="text-xs text-gray-600 dark:text-gray-400 border border-gray-100 dark:border-slate-700 rounded-lg p-2">
                          <div className="font-medium mb-1 flex items-center gap-1">
                            {new Date(h.changedAt).toLocaleString()}{' \u00B7 '}
                            {h.changedBy && <Avatar user={h.changedBy} size={4} />}
                            {h.changedBy?.name || h.changedBy?.email || 'Unknown'}
                          </div>
                          {Object.entries(h.changes || {}).map(([field, val]: any) => (
                            <div key={field} className="capitalize">
                              <span className="font-medium">{fieldLabel[field] || field}:</span>{' '}
                              {isUserList(val.from) ? renderUsers(val.from) : <span>{val.from == null ? '\u2014' : String(val.from)}</span>}
                              {' \u2192 '}
                              {isUserList(val.to) ? renderUsers(val.to) : <span>{val.to == null ? '\u2014' : String(val.to)}</span>}
                            </div>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Close menus on outside click */}
      {menuOpenId && <div className="fixed inset-0 z-10" onClick={() => setMenuOpenId(null)} />}
    </div>
  )
}
