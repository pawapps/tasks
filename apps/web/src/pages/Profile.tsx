import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const ANIMALS = [
  { key: 'animal_cat', label: 'Cat', emoji: '🐱' },
  { key: 'animal_dog', label: 'Dog', emoji: '🐶' },
  { key: 'animal_fox', label: 'Fox', emoji: '🦊' },
  { key: 'animal_owl', label: 'Owl', emoji: '🦉' },
  { key: 'animal_panda', label: 'Panda', emoji: '🐼' },
  { key: 'animal_frog', label: 'Frog', emoji: '🐸' },
  { key: 'animal_penguin', label: 'Penguin', emoji: '🐧' },
  { key: 'animal_rabbit', label: 'Rabbit', emoji: '🐰' }
]

export default function Profile(){
  const [user, setUser] = useState<{ id: string; email?: string; name?: string; avatar?: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const navigate = useNavigate()

  async function load() {
    try {
      const res = await fetch('http://localhost:4000/auth/me', { credentials: 'include' })
      if (!res.ok) return setUser(null)
      const data = await res.json()
      setUser(data)
      setName(data.name || '')
      setAvatar(data.avatar || 'initial')
    } catch (err) {
      setUser(null)
    }
  }

  useEffect(() => { load(); }, [])

  const [friendsData, setFriendsData] = useState<any>(null)
  const [inviteEmail, setInviteEmail] = useState('')

  async function loadFriends(){
    try {
      const res = await fetch('http://localhost:4000/friends', { credentials: 'include' })
      if (!res.ok) return setFriendsData(null)
      const data = await res.json()
      setFriendsData(data)
    } catch (err) { setFriendsData(null) }
  }

  useEffect(() => { loadFriends() }, [])

  async function sendInvite(){
    if (!inviteEmail) return alert('Email required')
    const res = await fetch('http://localhost:4000/friends/invite', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: inviteEmail }) })
    const d = await res.json()
    if (!res.ok) return alert(d.error || 'Failed')
    setInviteEmail('')
    loadFriends()
    if (d.warn) return alert('Invitation recorded, but failed to send email: ' + (d.message || d.warn))
    alert('Invitation sent')
  }

  async function cancelRequest(id: string){
    const res = await fetch(`http://localhost:4000/friends/requests/${id}`, { method: 'DELETE', credentials: 'include' })
    if (!res.ok) { const d = await res.json(); return alert(d.error || 'Failed') }
    loadFriends()
  }

  async function removeFriend(id: string){
    if (!confirm('Remove friend?')) return
    const res = await fetch(`http://localhost:4000/friends/${id}`, { method: 'DELETE', credentials: 'include' })
    if (!res.ok) { const d = await res.json(); return alert(d.error || 'Failed') }
    loadFriends()
  }

  async function save() {
    const payload: any = { name, avatar }
    if (newPassword) payload.newPassword = newPassword
    if (newPassword) payload.currentPassword = currentPassword
    const res = await fetch('http://localhost:4000/auth/me', { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    const data = await res.json()
    if (!res.ok) return alert(data.error || 'Failed')
    window.dispatchEvent(new Event('auth-changed'))
    setEditing(false)
    setCurrentPassword('')
    setNewPassword('')
    load()
  }

  if (!user) return (
    <div className="max-w-md mx-auto">
      <div className="bg-white dark:bg-slate-900 shadow rounded p-4 text-gray-900 dark:text-gray-100">Not logged in</div>
    </div>
  )

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-white dark:bg-slate-900 shadow rounded p-4 text-gray-900 dark:text-gray-100">
        <h3 className="text-lg font-semibold mb-3">Profile</h3>
        {!editing ? (
          <div>
            <div className="mb-2"><strong>Email:</strong> {user.email}</div>
            <div className="mb-2 flex items-center gap-3">
              <strong>Name:</strong>
              <div>{user.name || '(not set)'}</div>
              <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-semibold">{user.avatar && user.avatar !== 'initial' ? ANIMALS.find(a => a.key === user.avatar)?.emoji : (user.name ? user.name.charAt(0).toUpperCase() : (user.email ? user.email.charAt(0).toUpperCase() : '?'))}</div>
            </div>
            <div className="flex gap-2 mt-3">
              <button className="bg-indigo-600 text-white px-3 py-1 rounded" onClick={() => setEditing(true)}>Edit</button>
              <button className="px-3 py-1 border rounded" onClick={() => navigate('/boards')}>Back</button>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-2">
              <label className="block text-sm">Name</label>
              <input className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="mb-2">
              <label className="block text-sm">Avatar</label>
              <div className="flex gap-2 items-center mb-2">
                <button type="button" onClick={() => setAvatar('initial')} className={`w-10 h-10 rounded-full flex items-center justify-center ${avatar === 'initial' ? 'ring-2 ring-indigo-500' : ''}`}>{name ? name.charAt(0).toUpperCase() : (user?.email ? user.email.charAt(0).toUpperCase() : '?')}</button>
                {ANIMALS.map(a => (
                  <button key={a.key} type="button" onClick={() => setAvatar(a.key)} className={`w-10 h-10 rounded-full flex items-center justify-center ${avatar === a.key ? 'ring-2 ring-indigo-500' : ''}`}>{a.emoji}</button>
                ))}
              </div>
              <label className="block text-sm">Current password (required to change password)</label>
              <input type="password" className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
            </div>
            <div className="mb-2">
              <label className="block text-sm">New password</label>
              <input type="password" className="w-full border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            </div>
            <div className="flex gap-2 mt-3">
              <button className="bg-indigo-600 text-white px-3 py-1 rounded" onClick={save}>Save</button>
              <button className="px-3 py-1 border rounded" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
      <div className="mt-4 max-w-md mx-auto">
        <div className="bg-white dark:bg-slate-900 shadow rounded p-4 text-gray-900 dark:text-gray-100">
          <h4 className="font-semibold mb-2">Friends</h4>
          <div className="mb-2">
            <label className="block text-sm">Invite by email</label>
            <div className="flex gap-2 mt-2">
              <input value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} className="flex-1 border rounded px-2 py-1 bg-white dark:bg-slate-800 text-gray-900 dark:text-gray-100" placeholder="friend@example.com" />
              <button className="px-3 py-1 bg-indigo-600 text-white rounded" onClick={sendInvite}>Invite</button>
            </div>
          </div>

          <div className="mb-3">
            <div className="font-semibold">Your friends</div>
            {friendsData?.friends?.length ? (
              <div className="mt-2 space-y-2">
                {friendsData.friends.map((f: any) => (
                  <div key={f._id} className="flex items-center justify-between p-2 border rounded">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center">{f.avatar && f.avatar !== 'initial' ? ANIMALS.find(a => a.key === f.avatar)?.emoji : (f.name ? f.name.charAt(0).toUpperCase() : (f.email ? f.email.charAt(0).toUpperCase() : '?'))}</div>
                      <div>{f.name || f.email}</div>
                    </div>
                    <div>
                      <button className="text-sm text-red-600" onClick={() => removeFriend(f._id)}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-gray-600 mt-2">No friends yet</div>
            )}
          </div>

          <div className="mb-3">
            <div className="font-semibold">Outgoing invitations</div>
            {friendsData?.outgoing?.length ? (
              <div className="mt-2 space-y-2">
                {friendsData.outgoing.map((o: any) => (
                  <div key={o._id} className="flex items-center justify-between p-2 border rounded">
                    <div>{o.recipientEmail}</div>
                    <div><button className="text-sm text-gray-700" onClick={() => cancelRequest(o._id)}>Cancel</button></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-gray-600 mt-2">No outgoing invites</div>
            )}
          </div>

          <div>
            <div className="font-semibold">Incoming invitations</div>
            {friendsData?.incoming?.length ? (
              <div className="mt-2 space-y-2">
                {friendsData.incoming.map((i: any) => (
                  <div key={i._id} className="flex items-center justify-between p-2 border rounded">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center">{i.requester?.avatar && i.requester?.avatar !== 'initial' ? ANIMALS.find(a => a.key === i.requester.avatar)?.emoji : (i.requester?.name ? i.requester.name.charAt(0).toUpperCase() : (i.requester?.email ? i.requester.email.charAt(0).toUpperCase() : '?'))}</div>
                      <div>{i.requester?.name || i.requester?.email}</div>
                    </div>
                    <div className="flex gap-2">
                      <button className="text-sm text-indigo-600" onClick={async () => {
                        // confirm by token (requires auth)
                        const res = await fetch('http://localhost:4000/friends/confirm', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: i.token }) })
                        if (!res.ok) { const d = await res.json(); return alert(d.error || 'Failed') }
                        loadFriends()
                      }}>Accept</button>
                      <button className="text-sm text-gray-700" onClick={() => cancelRequest(i._id)}>Decline</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-gray-600 mt-2">No incoming invites</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
