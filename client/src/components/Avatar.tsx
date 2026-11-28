import { avatarById, participantAvatar, type AvatarOption } from '../data/avatars'
 import type { Participant } from '../types/game'

export function AvatarGlyph({ option, size = 36, className = '' }: { option: AvatarOption; size?: number; className?: string }) {
 return <span className={`avatar-glyph ${className}`} style={{ width: size, height: size, fontSize: size * 0.5, background: `linear-gradient(150deg, ${option.from}, ${option.to})` }} aria-label={`${option.label} avatar`}>{option.glyph}</span>
 }

/**
 * Renders a participant's avatar: an uploaded photo (custom) or a built-in
 * glyph tile. Falls back to the default built-in avatar when unknown.
 */
 export function Avatar({ participant, size = 36, className = '' }: { participant: Pick<Participant, 'avatar'> & { id?: string }; size?: number; className?: string }) {
 // photo URL is resolved by the parent (playerView provides avatarUrl); when
 // not provided we always render the built-in glyph (safe default).
 return <AvatarGlyph option={avatarById(participant.avatar)} size={size} className={className} />
 }

/** Convenience resolver used by lists that have the resolved URL available. */
 export function ParticipantAvatar({ participant, avatarUrl, size = 36, className = '' }: { participant: Participant; avatarUrl?: string | null; size?: number; className?: string }) {
 const resolved = participantAvatar(participant, avatarUrl)
 if (resolved.kind === 'photo') return <img className={`avatar-photo ${className}`} src={resolved.url} alt={`${participant.name} avatar`} width={size} height={size} style={{ width: size, height: size }} loading="lazy"/>
 return <AvatarGlyph option={resolved.option} size={size} className={className} />
 }
