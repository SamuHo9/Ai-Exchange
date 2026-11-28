import { io } from 'socket.io-client'
 export const socket = io({
 autoConnect: true,
 transports: ['websocket', 'polling'],
 reconnection: true,
 reconnectionAttempts: Infinity,
 reconnectionDelay: 800,
 reconnectionDelayMax: 4000,
 })

/** Default acknowledgement timeout for host actions (ms). */
 export const ACK_TIMEOUT_MS = 5000

export interface AckOk<T = unknown> { ok: true; result?: T }
 export interface AckFail { ok: false; error: string }
 export type Ack<T = unknown> = AckOk<T> | AckFail

/**
 * Emit a Socket.IO event and resolve with its server acknowledgement,
 * or reject with a timeout error if the server never responds.
 * This replaces fire-and-forget emits for every async action so buttons
 * can show real loading states and surface real server errors.
 */
 export function emitWithAck<T = unknown>(event: string, payload?: unknown, timeoutMs = ACK_TIMEOUT_MS): Promise<Ack<T>> {
 return new Promise(resolve => {
 let settled = false
 const timer = setTimeout(() => {
 if (settled) return
 settled = true
 resolve({ ok: false, error: `No response from the server for “${event}”. Check the connection and try again.` })
 }, timeoutMs)
 socket.emit(event, payload, (result: Ack<T>) => {
 if (settled) return
 settled = true
 clearTimeout(timer)
 if (result && typeof result === 'object' && 'ok' in result) resolve(result)
 else resolve({ ok: true, result: undefined })
 })
 })
 }
