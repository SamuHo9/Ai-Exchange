import { deleteAvatarMedia, getAvatarMedia, getParticipant, saveAvatarMedia, setParticipantAvatar } from '../repositories/database'

/**
 * Participant avatars.
 * - Built-in avatars: a curated set of original, event-appropriate graphics
 * (client-side SVG-like emoji/initial tokens). Stored as a plain ID string.
 * - Custom avatars (optional camera/upload): the client crops/resizes to a
 * square ~256px image and submits a base64 payload. The server validates
 * MIME + magic bytes + size before storing it in SQLite (demo-only local
 * storage, documented in the README).
 */
 export const BUILTIN_AVATARS = [
 { id: 'nova', label: 'Nova', glyph: '🚀' },
 { id: 'circuit', label: 'Circuit', glyph: '⚡' },
 { id: 'prism', label: 'Prism', glyph: '💠' },
 { id: 'orbit', label: 'Orbit', glyph: '🪐' },
 { id: 'spark', label: 'Spark', glyph: '✨' },
 { id: 'signal', label: 'Signal', glyph: '📡' },
 { id: 'crown', label: 'Crown', glyph: '👑' },
 { id: 'bolt', label: 'Bolt', glyph: '🔷' },
 ] as const
 export const DEFAULT_AVATAR = 'nova'
 export const avatarLabel = (id: string) => BUILTIN_AVATARS.find(a => a.id === id)?.label ?? DEFAULT_AVATAR

/** Accept only a known built-in ID; anything else falls back to the default. */
 export const sanitizeAvatarId = (raw: unknown): string => {
 if (typeof raw !== 'string') return DEFAULT_AVATAR
 return BUILTIN_AVATARS.some(a => a.id === raw) ? raw : DEFAULT_AVATAR
 }

export const AVATAR_MAX_BYTES = 200 * 1024
 const MIME_TO_SIGNATURE: [RegExp, Buffer, number][] = [
 [/^image\/jpeg$/, Buffer.from([0xff, 0xd8, 0xff]), 0],
 [/^image\/png$/, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 0],
 [/^image\/webp$/, Buffer.from([0x52, 0x49, 0x46, 0x46]), 0], // RIFF....WEBP
 ]

/**
 * Validate a base64 image payload: known MIME, matching magic bytes (the
 * browser-provided MIME type is NOT trusted), and strict size limit.
 * Returns the decoded Buffer or throws with a human-readable reason.
 */
 export const validateAvatarPayload = (base64: string, mime: string): Buffer => {
 const rule = MIME_TO_SIGNATURE.find(([re]) => re.test(mime))
 if (!rule) throw new Error('Avatar images must be JPEG, PNG, or WebP.')
 let buffer: Buffer
 try { buffer = Buffer.from(base64, 'base64') } catch { throw new Error('Avatar image could not be decoded.') }
 if (!buffer.length) throw new Error('Avatar image is empty.')
 if (buffer.length > AVATAR_MAX_BYTES) throw new Error(`Avatar image is too large (max ${AVATAR_MAX_BYTES / 1024} KB).`)
 const [sig, offset] = [rule[1], rule[2]]
 if (buffer.length < offset + sig.length || !buffer.subarray(offset, offset + sig.length).equals(sig)) throw new Error('Avatar image data does not match the declared type.')
 if (mime === 'image/webp' && buffer.toString('ascii', 8, 12) !== 'WEBP') throw new Error('Avatar image is not a valid WebP file.')
 return buffer
 }

export const setAvatar = (participantId: string, payload: unknown) => {
 const p = getParticipant(participantId)
 if (!p) throw new Error('Unknown participant. Join the event first.')
 const data = payload as { avatar?: unknown; avatarData?: string; avatarMime?: string } | undefined
 if (!data || typeof data !== 'object') throw new Error('Invalid avatar payload.')
 if (data.avatar !== undefined) {
 // Built-in avatar: only the ID is stored (no photo); any previous photo is removed.
 const id = sanitizeAvatarId(data.avatar)
 deleteAvatarMedia(participantId)
 setParticipantAvatar(participantId, id)
 return { avatar: id, custom: false }
 }
 if (typeof data.avatarData === 'string' && typeof data.avatarMime === 'string') {
 const buffer = validateAvatarPayload(data.avatarData, data.avatarMime)
 saveAvatarMedia(participantId, buffer, data.avatarMime)
 // The participants.avatar column always holds a built-in ID; the photo itself
 // marks the participant as "custom" until a built-in avatar is picked again.
 setParticipantAvatar(participantId, sanitizeAvatarId(data.avatar ?? getParticipant(participantId)?.avatar ?? DEFAULT_AVATAR))
 return { avatar: 'custom', custom: true }
 }
 throw new Error('Provide an avatar ID or an avatar image.')
 }

/** Resolve the avatar to send to a client: 'custom' when a photo exists, else the stored ID. */
 export const resolveAvatar = (participantId: string, storedAvatar: string): string => {
 if (getAvatarMedia(participantId)) return 'custom'
 return sanitizeAvatarId(storedAvatar)
 }
