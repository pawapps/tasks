import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Avatar from './Avatar'

type User = { id: string; email?: string; name?: string }

export default function Header(){
  const [user, setUser] = useState<User | null>(null)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const navigate = useNavigate();

  async function loadUser(){
    try {
      const res = await fetch('http://localhost:4000/auth/me', { credentials: 'include' });
      if (!res.ok) return setUser(null);
      const data = await res.json();
      setUser(data);
    } catch (err) {
      setUser(null);
    }
  }

  useEffect(() => { loadUser(); }, []);
  useEffect(() => {
    // initialize theme from localStorage or system preference
    const stored = localStorage.getItem('theme') as 'light' | 'dark' | null
    const preferDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    const initial = stored || (preferDark ? 'dark' : 'light')
    setTheme(initial)
    if (initial === 'dark') document.documentElement.classList.add('dark')
    else document.documentElement.classList.remove('dark')
  }, [])
  useEffect(() => {
    const handler = () => loadUser();
    window.addEventListener('auth-changed', handler);
    return () => window.removeEventListener('auth-changed', handler);
  }, []);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!menuRef.current) return
      if (!(e.target instanceof Node)) return
      if (!menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('click', onDoc)
    return () => document.removeEventListener('click', onDoc)
  }, [])

  async function logout(){
    try {
      await fetch('http://localhost:4000/auth/logout', { method: 'POST', credentials: 'include' });
    } catch (err) {
      console.error(err);
    }
    setUser(null);
    window.dispatchEvent(new Event('auth-changed'));
    navigate('/login');
  }

  function toggleTheme(){
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    localStorage.setItem('theme', next)
    if (next === 'dark') document.documentElement.classList.add('dark')
    else document.documentElement.classList.remove('dark')
  }

  function renderAvatar(){
    if (!user) return <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-slate-700" />
    const avatar = (user as any).avatar
    if (avatar && avatar.startsWith && avatar.startsWith('animal_')){
      const map: any = { animal_cat: '🐱', animal_dog: '🐶', animal_fox: '🦊', animal_owl: '🦉', animal_panda: '🐼', animal_frog: '🐸', animal_penguin: '🐧', animal_rabbit: '🐰' }
      return <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-semibold">{map[avatar] || '🐾'}</div>
    }
    const letter = (user.name || user.email || 'U').charAt(0).toUpperCase()
    return <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-semibold">{letter}</div>
  }

  return (
    <header className="w-full shadow-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold">TT</div>
          <div>
            <div className="text-lg font-semibold">Task Tracker</div>
            <div className="text-sm text-gray-500 dark:text-gray-300">Just do it already</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/boards"><button className="bg-indigo-600 text-white px-3 py-1 rounded">Boards</button></Link>
          <button onClick={toggleTheme} aria-label="Toggle theme" className="text-xl px-2 py-1">
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <div className="relative" ref={menuRef}>
            <button onClick={() => setMenuOpen(s => !s)} className="flex items-center gap-2 px-3 py-1 border rounded bg-transparent">
              {user ? <Avatar user={user} size={8} /> : <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-slate-700" />}
              <svg className="w-4 h-4 text-gray-700 dark:text-gray-200" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 011.08 1.04l-4.25 4.25a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded shadow z-10">
                <div className="p-2">
                  <Link to="/boards" onClick={() => setMenuOpen(false)} className="block px-2 py-1 text-sm text-gray-800 dark:text-gray-100">Boards</Link>
                  {user ? (
                    <>
                      <Link to="/profile" onClick={() => setMenuOpen(false)} className="block px-2 py-1 text-sm text-gray-800 dark:text-gray-100">Profile</Link>
                      <button onClick={() => { setMenuOpen(false); logout() }} className="w-full text-left px-2 py-1 text-sm text-red-600">Log out</button>
                    </>
                  ) : (
                    <>
                      <Link to="/login" onClick={() => setMenuOpen(false)} className="block px-2 py-1 text-sm text-gray-800 dark:text-gray-100">Log in</Link>
                      <Link to="/register" onClick={() => setMenuOpen(false)} className="block px-2 py-1 text-sm text-gray-800 dark:text-gray-100">Register</Link>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
