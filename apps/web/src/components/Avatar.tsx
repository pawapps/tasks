import React from 'react'

const ANIMAL_EMOJI: Record<string, string> = {
  animal_cat: '🐱', animal_dog: '🐶', animal_fox: '🦊', animal_owl: '🦉',
  animal_panda: '🐼', animal_frog: '🐸', animal_penguin: '🐧', animal_rabbit: '🐰'
}

type AvatarUser = { name?: string; email?: string; avatar?: string }

export default function Avatar({ user, size = 8 }: { user: AvatarUser; size?: number }) {
  const cls = `w-${size} h-${size} rounded-full flex items-center justify-center font-semibold shrink-0`
  if (user.avatar && ANIMAL_EMOJI[user.avatar]) {
    return <div className={`${cls} bg-indigo-600 text-white`}>{ANIMAL_EMOJI[user.avatar]}</div>
  }
  const letter = (user.name || user.email || '?').charAt(0).toUpperCase()
  return <div className={`${cls} bg-indigo-600 text-white`}>{letter}</div>
}
