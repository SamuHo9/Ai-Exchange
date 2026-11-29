  

 /**
 * Live check against the running server and the REAL data/demo.sqlite.
 * Non-destructive: only verifies the resume path for an EXISTING GID (the
 * reported bug), invalid-GID handling, and a leading-zero GID.
 */
 import { io } from 'socket.io-client'

  

 const URL = 'http://localhost:3001'
 const s = io(URL, { transports: ['websocket'] })
 let failures = 0
 const check = (label, cond, detail) => { if (!cond) failures++; console.log((cond ? '  ✓ ' : '  ✗ ') + label + (cond || !detail ? '' : ` — ${detail}`)) }

  

 const ack = (event, payload) => new Promise(res => s.emit(event, payload, res))

  

 await new Promise(r => s.once('snapshot', r))

  

 console.log('== Real-DB GID verification (no reset) ==')

  

 // 1. The reported bug: the user's own existing GID 777485 ("JJoe" from an old session).
 const a = await ack('participant:join', { name: 'JJoe', employeeId: '777485' })
 check('existing GID 777485 RESUMES (no "already registered" error)', a?.ok === true && a?.result?.status === 'PLAYER_RESUMED', JSON.stringify(a)?.slice(0, 140))
 const existingId = a?.result?.participant?.id

  

 // 2. Repeated join with the same GID: idempotent, same player, no duplicate.
 const b = await ack('participant:join', { name: 'JJoe', employeeId: '777485' })
 check('repeat join returns the SAME player', b?.ok === true && b?.result?.participant?.id === existingId)

  

 // 3. A leading-zero GID is a valid GID (never INVALID_GID, never numeric-mangled).
 const zeroGid = '0' + String(10000 + Math.floor(Math.random() * 89999)).slice(0, 5)
 const c = await ack('participant:join', { name: 'Zero Probe', employeeId: zeroGid })
 check(`leading-zero GID ${zeroGid} accepted (not INVALID_GID)`, c?.ok === true && (c?.result?.status === 'PLAYER_CREATED' || c?.result?.status === 'PLAYER_RESUMED'), JSON.stringify(c)?.slice(0, 140))
 const c2 = await ack('participant:join', { name: 'Zero Probe', employeeId: zeroGid })
 check(`leading-zero GID ${zeroGid} resumes on repeat`, c2?.ok === true && c2?.result?.participant?.id === c?.result?.participant?.id)

  

 // 4. Invalid symbol ID rejected with the friendly message, nothing created.
 const d = await ack('participant:join', { name: 'Bad', employeeId: 'bad!id' })
 check('invalid symbol ID rejected with clear message', d?.ok === false && /1–64 characters/i.test(d?.error ?? ''), JSON.stringify(d)?.slice(0, 140))

  

 // 5. Host page still authorizes via the demo PIN.
 const host = io(URL, { transports: ['websocket'] })
 await new Promise(r => host.once('snapshot', r))
 const auth = await new Promise(res => host.emit('host:authenticate', '2468', res))
 check('host PIN still works', auth?.ok === true)

  

 console.log(failures === 0 ? '== REAL-DB CHECKS PASSED ==' : `== ${failures} FAILED ==`)
 s.close(); host.close()
 process.exit(failures === 0 ? 0 : 1)

  

  
