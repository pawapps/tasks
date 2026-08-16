import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'

export default function NewBoard(){
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const navigate = useNavigate()

  async function create(e?: React.FormEvent){
    if (e) e.preventDefault()
    if (!title) return alert('Title required')
    const res = await fetch('http://localhost:4000/boards', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, description }) })
    if (res.ok) {
      const b = await res.json()
      navigate(`/boards/${b._id}`)
    } else {
      const d = await res.json(); alert(d.error || 'Failed')
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white dark:bg-slate-900 p-4 rounded shadow">
        <h3 className="text-lg font-semibold mb-3">New Board</h3>
        <form onSubmit={create}>
          <div className="mb-2">
            <label className="block text-sm mb-1">Title *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" />
          </div>
          <div className="mb-2">
            <label className="block text-sm mb-1">Description</label>
            <input value={description} onChange={e => setDescription(e.target.value)} className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" />
          </div>
          <div className="flex gap-2">
            <button className="bg-indigo-600 text-white px-3 py-1 rounded" type="submit">Create</button>
            <button type="button" className="px-3 py-1 border rounded" onClick={() => navigate('/boards')}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  )
}
