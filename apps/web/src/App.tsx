import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Header from './components/Header'
import Login from './pages/Login'
import Register from './pages/Register'
import Profile from './pages/Profile'
import BoardsDashboard from './pages/BoardsDashboard'
import BoardPage from './pages/BoardPage'
import NewBoard from './pages/NewBoard'
import NewTask from './pages/NewTask'
import FriendConfirm from './pages/FriendConfirm'

export default function App() {
  return (
    <div className="min-h-screen">
      <Header />
      <main className="max-w-4xl mx-auto px-4 py-6">
        <Routes>
          <Route path="/" element={<Navigate to="/boards" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/boards" element={<BoardsDashboard />} />
          <Route path="/boards/new" element={<NewBoard />} />
          <Route path="/boards/:id" element={<BoardPage />} />
          <Route path="/boards/:id/tasks/new" element={<NewTask />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/friends/confirm" element={<FriendConfirm />} />
        </Routes>
      </main>
    </div>
  )
}
