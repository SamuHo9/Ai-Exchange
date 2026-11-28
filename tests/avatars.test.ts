import { beforeEach, describe, expect, it } from 'vitest'
 import { clearGame, deleteAvatarMedia, getAvatarMedia, getParticipant } from '../server/src/repositories/database'
 import { BUILTIN_AVATARS, DEFAULT_AVATAR, sanitizeAvatarId, setAvatar, validateAvatarPayload } from '../server/src/services/avatarService'
 import { joinPlayer, participantAvatar, participantAvatarUrl } from '../server/src/services/gameService'

/** A minimal valid PNG: 8-byte signature + 1x1 white pixel (22 bytes total). */
 const PNG_1X1 = Buffer.from(
 '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c626001000000ffff03000006000557bfabd40000000049454e44ae426082',
 'hex',
 )

const reset = () => { clearGame() }

describe('Avatar service (built-in + validated photo)', () => {
 beforeEach(reset)

 it('only accepts known built-in IDs and falls back to the default', () => {
 for (const a of BUILTIN_AVATARS) expect(sanitizeAvatarId(a.id)).toBe(a.id)
 expect(sanitizeAvatarId('not-an-avatar')).toBe(DEFAULT_AVATAR)
 expect(sanitizeAvatarId(undefined)).toBe(DEFAULT_AVATAR)
 expect(sanitizeAvatarId(42)).toBe(DEFAULT_AVATAR)
 })

 it('rejects unknown MIME types, empty and oversized payloads', () => {
 expect(() => validateAvatarPayload('AAA=', 'image/svg+xml')).toThrow(/JPEG, PNG, or WebP/)
 expect(() => validateAvatarPayload('', 'image/png')).toThrow(/empty/)
 expect(() => validateAvatarPayload(Buffer.alloc(250 * 1024).toString('base64'), 'image/png')).toThrow(/too large/)
 })
it('rejects magic bytes that do not match the declared type (spoofed MIME)', () => {
 // Claims PNG but the bytes are actually JPEG.
 const jpegBytes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)])
 expect(() => validateAvatarPayload(jpegBytes.toString('base64'), 'image/png')).toThrow(/does not match/)
 })

 it('accepts a valid PNG and stores it for the participant', () => {
 const p = joinPlayer('Photo', '700001') as any
 const result = setAvatar(p.participant.id, { avatarData: PNG_1X1.toString('base64'), avatarMime: 'image/png' })
 expect(result.custom).toBe(true)
 const stored = getAvatarMedia(p.participant.id)!
 expect(stored.mime).toBe('image/png')
 expect(stored.data.equals(PNG_1X1)).toBe(true)
 expect(participantAvatar(p.participant.id)).toBe('custom')
 expect(participantAvatarUrl(p.participant.id)?.startsWith('data:image/png;base64,')).toBe(true)
 })

 it('picking a built-in avatar removes the photo again', () => {
 const p = joinPlayer('Photo', '700002') as any
 setAvatar(p.participant.id, { avatarData: PNG_1X1.toString('base64'), avatarMime: 'image/png' })
 const result = setAvatar(p.participant.id, { avatar: 'prism' })
 expect(result.custom).toBe(false)
 expect(result.avatar).toBe('prism')
 expect(getAvatarMedia(p.participant.id)).toBeUndefined()
 expect(getParticipant(p.participant.id)?.avatar).toBe('prism')
 expect(participantAvatar(p.participant.id)).toBe('prism')
 deleteAvatarMedia(p.participant.id) // cleanup symmetry
 })

 it('requires a joined participant and a well-formed payload', () => {
 expect(() => setAvatar('missing-participant', { avatar: 'nova' })).toThrow(/Unknown participant/)
 const p = joinPlayer('Photo', '700003') as any
 expect(() => setAvatar(p.participant.id, null)).toThrow(/Invalid avatar payload/)
 expect(() => setAvatar(p.participant.id, { something: 'else' })).toThrow(/avatar ID or an avatar image/)
 })
 })
