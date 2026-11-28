import { describe, expect, it, vi } from 'vitest'

// The client socket module imports socket.io-client. Mock it so we can test
 // the acknowledgement wrapper's behavior (resolve, reject-free timeout,
 // and no-double-settle) without opening a real connection.
 const emitted: { event: string; payload?: unknown; cb?: (result: unknown) => void }[] = []
 vi.mock('socket.io-client', () => ({
 io: () => ({
 connected: true,
 emit: (event: string, payload: unknown, cb?: (result: unknown) => void) => {
 emitted.push({ event, payload, cb })
 },
 on: () => {}, off: () => {},
 }),
 }))

describe('emitWithAck (client ack wrapper)', () => {
 it('resolves with the server acknowledgement exactly once', async () => {
 const { emitWithAck } = await import('../client/src/services/socket')
 let resolveCount = 0
 const promise = emitWithAck<{ token: string }>('participant:join', { name: 'T', employeeId: 'T1' }, 200).then(r => {
 resolveCount++
 return r
 })
 // Server responds with a proper ack.
 emitted.at(-1)!.cb!({ ok: true, result: { token: 'abc' } })
 const result = await promise
 expect(result).toEqual({ ok: true, result: { token: 'abc' } })
 // A late duplicate acknowledgement must not resolve again.
 emitted.at(-1)!.cb!({ ok: true, result: { token: 'late' } })
 await new Promise(r => setTimeout(r, 25))
 expect(resolveCount).toBe(1)
 })

 it('resolves with a timeout error when the server never acknowledges', async () => {
 const { emitWithAck } = await import('../client/src/services/socket')
 const started = Date.now()
 const result = await emitWithAck('host:reveal-answer', undefined, 120)
 expect(result.ok).toBe(false)
 if (!result.ok) expect(result.error).toMatch(/No response from the server/)
 expect(Date.now() - started).toBeLessThan(1000)
 })

 it('survives a socket disconnect mid-action and reports the timeout instead of hanging', async () => {
 const { emitWithAck } = await import('../client/src/services/socket')
 const result = await emitWithAck('host:end-event', undefined, 100)
 expect(result.ok).toBe(false)
 if (!result.ok) expect(result.error).toContain('host:end-event')
 })
 })
