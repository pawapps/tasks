import React, { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import Avatar from '../components/Avatar'

const PRIORITY_DOT: Record<string, string> = { high: 'bg-red-500', medium: 'bg-amber-400', low: 'bg-slate-300 dark:bg-slate-600' }
const PRIORITY_LABEL: Record<string, string> = { high: 'High', medium: 'Medium', low: 'Low' }
const BOARD_COLORS = ['bg-indigo-500','bg-violet-500','bg-sky-500','bg-emerald-500','bg-rose-500','bg-amber-500','bg-teal-500','bg-pink-500']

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

export default function BoardsDashboard(){
  const [boards, setBoards] = useState<any[]>([])
  const [urgent, setUrgent] = useState<any[] | null>(null)
  const [stats, setStats] = useState<Record<string, any>>({})
  const [me, setMe] = useState<any>(null)
  const [boardsOpen, setBoardsOpen] = useState(true)
  const navigate = useNavigate()

  async function load(){
    const [bRes, uRes, mRes, sRes] = await Promise.all([
      fetch('http://localhost:4000/boards', { credentials: 'include' }),
      fetch('http://localhost:4000/tasks/urgent', { credentials: 'include' }),
      fetch('http://localhost:4000/auth/me', { credentials: 'include' }),
      fetch('http://localhost:4000/boards/stats', { credentials: 'include' })
    ])
    if (bRes.ok) setBoards(await bRes.json())
    if (uRes.ok) setUrgent(await uRes.json())
    if (mRes.ok) setMe(await mRes.json())
    if (sRes.ok) setStats(await sRes.json())
  }

  useEffect(() => { load() }, [])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="max-w-2xl mx-auto px-4 pb-24">

      {/* Greeting */}
      <div className="pt-6 pb-4">
        <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">{greeting}{me?.name ? `, ${me.name.split(' ')[0]}` : ''} {'\uD83D\uDC4B'}</div>
        <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
      </div>

      {/* Urgent tasks */}
      <section className="mb-6">
        <h2 className="font-semibold text-gray-800 dark:text-gray-200 mb-2">Urgent &amp; upcoming</h2>
        {urgent === null ? (
          <div className="text-sm text-gray-500 dark:text-gray-400">Loading{'\u2026'}</div>
        ) : urgent.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 dark:border-slate-600 p-6 text-center text-sm text-gray-500 dark:text-gray-400">
            {'\uD83C\uDF89'} Nothing urgent right now
          </div>
        ) : (
          <div className="space-y-2">
            {urgent.map(t => {
              const overdue = t.dueDate && new Date(t.dueDate).getTime() < Date.now()
              const borderColor = overdue ? 'border-l-red-500' : t.priority === 'high' ? 'border-l-amber-400' : 'border-l-transparent'
              return (
                <Link key={t._id} to={`/boards/${t.board?._id || t.board}`}
                  className={`block rounded-xl border border-l-4 bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 p-3 active:scale-[0.98] transition-transform ${borderColor}`}>
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-gray-900 dark:text-gray-100">{t.title}</div>
                      {t.description && <div className="text-sm text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">{t.description}</div>}
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                          <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_DOT[t.priority] || 'bg-slate-300'}`} />
                          {PRIORITY_LABEL[t.priority]}
                        </span>
                        <span className="text-xs text-gray-400 dark:text-gray-500">{t.board?.title}</span>
                        {t.dueDate && <span className="text-gray-300 dark:text-slate-600">{'\u00B7'}</span>}
                        <DueBadge dueDate={t.dueDate} />
                      </div>
                      {t.assignedTo?.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          <span className="text-xs text-gray-400 dark:text-gray-500 mr-0.5">Assigned:</span>
                          {t.assignedTo.map((a: any) => (
                            <span key={a._id || a.id} className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
                              <Avatar user={a} size={5} />{a.name || a.email}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <svg className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7"/></svg>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* Boards â€” collapsible on mobile */}
      <section>
        <button
          className="w-full flex items-center justify-between mb-2"
          onClick={() => setBoardsOpen(o => !o)}
        >
          <h2 className="font-semibold text-gray-800 dark:text-gray-200">Boards ({boards.length})</h2>
          <div className="flex items-center gap-3">
            <span onClick={e => { e.stopPropagation(); navigate('/boards/new') }} className="text-sm text-indigo-600 dark:text-indigo-400 font-medium">+ New</span>
            <svg className={`w-4 h-4 text-gray-400 transition-transform ${boardsOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7"/></svg>
          </div>
        </button>
        {boardsOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {boards.map((b, i) => {
              const colorClass = b.color && b.color.startsWith('bg-') ? b.color : BOARD_COLORS[i % BOARD_COLORS.length]
              const isShared = b.owner && me && String(b.owner._id || b.owner.id || b.owner) !== me.id
              const boardStats = stats[b._id] || {}
              // collect all members: owner + shared users
              const members: any[] = []
              if (b.owner) members.push(b.owner)
              if (b.shared) for (const s of b.shared){ if (s.user && (s.user._id || s.user.id)) members.push(s.user) }
              return (
                <Link key={b._id} to={`/boards/${b._id}`}
                  className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 active:scale-[0.97] transition-transform overflow-hidden">
                  <div className={`${colorClass} h-2`} />
                  <div className="p-3">
                    <div className="font-semibold text-gray-900 dark:text-gray-100 leading-tight">{b.title}</div>
                    {b.description && <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-1">{b.description}</div>}
                    {isShared && <div className="text-xs text-indigo-500 dark:text-indigo-400 mt-0.5">Shared by {b.owner?.name || b.owner?.email}</div>}
                    <div className="flex items-center justify-between mt-2 gap-2">
                      {/* Member avatars */}
                      <div className="flex items-center gap-0.5">
                        {members.slice(0, 5).map((u: any, idx: number) => (
                          <div key={u._id || u.id || idx} className="-ml-1 first:ml-0 ring-2 ring-white dark:ring-slate-800 rounded-full">
                            <Avatar user={u} size={5} />
                          </div>
                        ))}
                        {members.length > 5 && <span className="text-xs text-gray-400 ml-1">+{members.length - 5}</span>}
                      </div>
                      {/* Task stats */}
                      <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 shrink-0">
                        {boardStats.activeCount != null && (
                          <span>{boardStats.activeCount} active</span>
                        )}
                        {boardStats.nextDue && (
                          <DueBadge dueDate={boardStats.nextDue} />
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              )
            })}
            {boards.length === 0 && (
              <button onClick={() => navigate('/boards/new')}
                className="col-span-2 rounded-xl border-2 border-dashed border-gray-300 dark:border-slate-600 p-8 text-center text-sm text-gray-500 dark:text-gray-400">
                Create your first board
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
