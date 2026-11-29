import { useEffect, useState } from 'react'
 import { socket } from '../services/socket'
 import type { AvatarInfo, PlayerState, Snapshot } from '../types/game'

export const TOKEN_KEY = 'ai-exchange-token'
 export const PLAYER_ID_KEY = 'ai-exchange-player-id'

/** Restore the local participant session (if any) using the stored token. */
 const restoreSession = (setPlayer: (value: PlayerState | null) => void) => {
 const token = localStorage.getItem(TOKEN_KEY)
 if (!token) {
 const id = localStorage.getItem(PLAYER_ID_KEY)
 if (id) socket.emit('participant:subscribe', id)
 return
 }
 socket.emit('participant:reconnect', token, (result: any) => {
 if (result?.ok) {
 setPlayer(result)
 socket.emit('participant:subscribe', result.participant.id)
 localStorage.setItem(PLAYER_ID_KEY, result.participant.id)
 } else {
 // The session no longer exists (e.g. after a reset) — start fresh.
 localStorage.removeItem(TOKEN_KEY)
 localStorage.removeItem(PLAYER_ID_KEY)
 setPlayer(null)
 }
 })
 }

export function useGame() {
 const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
 const [player, setPlayer] = useState<PlayerState | null>(null)
 const [connected, setConnected] = useState(socket.connected)
 const [message, setMessage] = useState('')
 useEffect(() => {
 const onSnap = (value: Snapshot) => {
  setSnapshot(value)
  setPlayer(prev => {
   if (!prev) return prev
   const qid = value.event?.questionId ?? null
   if (prev.answerQuestionId !== qid) {
    return { ...prev, answerQuestionId: qid, answerSubmitted: false, answerResult: null }
   }
   if (value.event?.phase === 'QUESTION_RESULT' && prev.answerSubmitted && !prev.answerResult) {
    socket.emit('participant:subscribe', prev.participant.id)
   }
   return prev
  })
 }
 const onPlayer = (value: PlayerState) => setPlayer(value)
 const onAvatar = (value: AvatarInfo) => {
 // Targeted avatar update for THIS participant (built-in pick or photo upload).
 setPlayer(prev => prev ? { ...prev, avatar: value.avatar, avatarUrl: value.avatarUrl ?? null } : prev)
 }
 const onConnect = () => { setConnected(true); restoreSession(setPlayer); setMessage('') }
 const onDisconnect = () => setConnected(false)
 // The server sends a plain string for auth failures and { action, message } for host actions.
 const onError = (value: string | { action?: string; message: string }) => setMessage(typeof value === 'string' ? value : value?.message ?? 'Action failed')
 const onCleared = () => {
 localStorage.removeItem(TOKEN_KEY)
 localStorage.removeItem(PLAYER_ID_KEY)
 setPlayer(null)
 setMessage('Your previous session was cleared. Join again to continue.')
 }
 socket.on('snapshot', onSnap); socket.on('participant:state', onPlayer); socket.on('participant:avatar', onAvatar); socket.on('action:error', onError); socket.on('participant:cleared', onCleared)
 socket.on('connect', onConnect); socket.on('disconnect', onDisconnect)
 const onSubmittedCount = (value: { submittedCount: number }) => {
  setSnapshot(prev => prev ? { ...prev, event: { ...prev.event, submittedCount: value.submittedCount } } : prev)
 }
 socket.on('question:submitted-count', onSubmittedCount)
 const onVisible = () => {
  if (document.visibilityState !== 'visible') return
  if (!socket.connected) socket.connect()
 }
 document.addEventListener('visibilitychange', onVisible)
 if (socket.connected) onConnect()
 return () => { socket.off('snapshot', onSnap); socket.off('participant:state', onPlayer); socket.off('participant:avatar', onAvatar); socket.off('action:error', onError); socket.off('participant:cleared', onCleared); socket.off('question:submitted-count', onSubmittedCount); socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); document.removeEventListener('visibilitychange', onVisible) }
 }, [])
 return { snapshot, player, connected, message, setMessage }
 }
