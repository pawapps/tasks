import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'

export default function AuthForm({ mode }: { mode: 'signup' | 'login' }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const navigate = useNavigate()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const body: any = { email, password }
    if (mode === 'signup') body.name = name
    const res = await fetch(`http://localhost:4000/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body)
    })
    const data = await res.json()
    if (!res.ok) {
      setMessage(data.error || 'Error')
    }
    else {
      setMessage(`Success: ${data.email}`)
      window.dispatchEvent(new Event('auth-changed'))
      navigate('/boards')
    }
  }

  return (
    <form onSubmit={submit} className="w-full max-w-md mx-auto p-4">
      {mode === 'signup' && (
        <div className="mb-3">
          <input className="w-full border rounded px-3 py-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 border-gray-300 dark:border-slate-700 placeholder-gray-500 dark:placeholder-gray-400" placeholder="Name" value={name} onChange={e => setName(e.target.value)} />
        </div>
      )}
      <div className="mb-3">
        <input className="w-full border rounded px-3 py-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 border-gray-300 dark:border-slate-700 placeholder-gray-500 dark:placeholder-gray-400" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
      </div>
      <div className="mb-3">
        <input className="w-full border rounded px-3 py-2 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100 border-gray-300 dark:border-slate-700 placeholder-gray-500 dark:placeholder-gray-400" placeholder="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} />
      </div>
      <div className="mt-2">
        <button className="bg-indigo-600 text-white px-4 py-2 rounded" type="submit">{mode === 'signup' ? 'Sign up' : 'Log in'}</button>
      </div>
      {message && <div className="mt-3 text-sm text-gray-900 dark:text-gray-100">{message}</div>}
    </form>
  )
}
