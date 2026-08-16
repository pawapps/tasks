import React, { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

export default function TasksPage(){
  const navigate = useNavigate()
  useEffect(() => { navigate('/boards', { replace: true }) }, [])
  return null
}
