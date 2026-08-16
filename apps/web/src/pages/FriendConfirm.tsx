import React, { useEffect, useState } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'

export default function FriendConfirm(){
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [status, setStatus] = useState<'loading'|'success'|'failed'|'loginNeeded'>('loading')
  const [message, setMessage] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!token) { setStatus('failed'); setMessage('Missing token'); return }
    (async () => {
      try {
        const res = await fetch('http://localhost:4000/friends/confirm', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
        const d = await res.json()
        if (res.status === 200) { setStatus('success'); setMessage('Friend added') }
        else if (res.status === 401) { setStatus('loginNeeded'); setMessage('Please log in to confirm this friend request.'); }
        else { setStatus('failed'); setMessage(d.error || 'Failed to confirm') }
      } catch (err: any) {
        setStatus('failed'); setMessage(err?.message || 'Network error')
      }
    })()
  }, [token])

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-white dark:bg-slate-900 shadow rounded p-6 text-gray-900 dark:text-gray-100">
        {status === 'loading' && <div>Confirming...</div>}
        {status === 'success' && (
          <div>
            <h3 className="text-lg font-semibold mb-2">Friend request confirmed</h3>
            <div className="mb-4">You and your friend are now connected.</div>
            <div className="flex gap-2">
              <button className="px-3 py-1 bg-indigo-600 text-white rounded" onClick={() => navigate('/profile')}>Go to profile</button>
              <Link to="/boards" className="px-3 py-1 border rounded">Boards</Link>
            </div>
          </div>
        )}
        {status === 'loginNeeded' && (
          <div>
            <h3 className="text-lg font-semibold mb-2">Sign in to confirm</h3>
            <div className="mb-4">{message}</div>
            <div className="flex gap-2">
              <Link to="/login" className="px-3 py-1 bg-indigo-600 text-white rounded">Sign in</Link>
              <Link to="/register" className="px-3 py-1 border rounded">Register</Link>
            </div>
          </div>
        )}
        {status === 'failed' && (
          <div>
            <h3 className="text-lg font-semibold mb-2">Confirmation failed</h3>
            <div className="mb-4">{message}</div>
            <div className="flex gap-2">
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
