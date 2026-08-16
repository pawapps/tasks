import React from 'react'
import AuthForm from '../components/AuthForm'

export default function Register(){
  return (
    <div className="w-full max-w-md mx-auto">
      <div className="shadow rounded p-4 bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100">
        <h3 className="text-lg font-semibold mb-2">Create account</h3>
        <AuthForm mode="signup" />
      </div>
    </div>
  )
}
