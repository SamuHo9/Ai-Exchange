import type { Participant } from '../types/game'

/**
 * Curated built-in avatar set (original, event-appropriate — no third-party
 * characters). IDs are the single source of truth shared with the server
 * (avatarService); each entry renders as a glyph on a brand-tinted gradient.
 */
 export interface AvatarOption { id: string; label: string; glyph: string; from: string; to: string }

export const AVATARS: AvatarOption[] = [
 { id: 'nova', label: 'Nova', glyph: '🚀', from: '#0c2b12', to: '#1a7f32' },
 { id: 'circuit', label: 'Circuit', glyph: '⚡', from: '#12240c', to: '#4d9e1f' },
 { id: 'prism', label: 'Prism', glyph: '💠', from: '#0a1f2b', to: '#1f7fa8' },
 { id: 'orbit', label: 'Orbit', glyph: '🪐', from: '#1c1430', to: '#6b46c1' },
 { id: 'spark', label: 'Spark', glyph: '✨', from: '#2b230c', to: '#a8841f' },
 { id: 'signal', label: 'Signal', glyph: '📡', from: '#0c2b26', to: '#1f9e8e' },
 { id: 'crown', label: 'Crown', glyph: '👑', from: '#2b120c', to: '#a8541f' },
 { id: 'bolt', label: 'Bolt', glyph: '🔷', from: '#101b2e', to: '#3b5bd6' },
 ]
 export const DEFAULT_AVATAR_ID = 'nova'
 export const avatarById = (id: string): AvatarOption => AVATARS.find(a => a.id === id) ?? AVATARS[0]

/** Resolve what an avatar element should show for a participant: built-in glyph or uploaded photo. */
 export const participantAvatar = (participant: Participant, avatarUrl?: string | null): { kind: 'glyph'; option: AvatarOption } | { kind: 'photo'; url: string } => {
 if (participant.avatar === 'custom' && avatarUrl) return { kind: 'photo', url: avatarUrl }
 return { kind: 'glyph', option: avatarById(participant.avatar ?? DEFAULT_AVATAR_ID) }
 }
