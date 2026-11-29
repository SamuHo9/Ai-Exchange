import Database from 'better-sqlite3'
 import { mkdirSync } from 'node:fs'
 import { dirname, resolve } from 'node:path'
 import { initialEventState } from '../services/eventStateService'
 import type { Cell } from '../types/domain'
 import { SEED_PRESENTERS, SEED_QUESTIONS } from '../data/seedCatalog'

const path = resolve(process.env.DATABASE_PATH ?? './data/demo.sqlite')
 mkdirSync(dirname(path), { recursive: true })
 export const db = new Database(path)
 db.pragma('journal_mode = WAL')
 db.exec(`
 CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS participants (id TEXT PRIMARY KEY, name TEXT NOT NULL, employeeId TEXT NOT NULL, simulated INTEGER NOT NULL, joinedAt INTEGER NOT NULL, score INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 0, responseMs INTEGER NOT NULL DEFAULT 0, correctCount INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, participantId TEXT NOT NULL UNIQUE);
 CREATE TABLE IF NOT EXISTS boards (participantId TEXT PRIMARY KEY, cells TEXT NOT NULL, lines TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS answers (participantId TEXT NOT NULL, questionId TEXT NOT NULL, choice INTEGER, submittedAt INTEGER, responseMs INTEGER NOT NULL, correct INTEGER NOT NULL, baseScore INTEGER NOT NULL, streakBonus INTEGER NOT NULL, earned INTEGER NOT NULL, PRIMARY KEY(participantId, questionId));
 CREATE TABLE IF NOT EXISTS bingo_wins (participantId TEXT NOT NULL, lineIndex INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(participantId, lineIndex));
 -- Authoritative presenter/question catalog (server-owned, host-editable).
 CREATE TABLE IF NOT EXISTS presenters (id TEXT PRIMARY KEY, name TEXT NOT NULL, title TEXT NOT NULL, orderIdx INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS questions (id TEXT PRIMARY KEY, number INTEGER NOT NULL, presenterId TEXT NOT NULL, text TEXT NOT NULL, choices TEXT NOT NULL, correctIndex INTEGER NOT NULL, explanation TEXT NOT NULL DEFAULT '', timeLimit INTEGER NOT NULL DEFAULT 20, maxScore INTEGER NOT NULL DEFAULT 1000, orderIdx INTEGER NOT NULL);
 -- Demo-only participant photo avatars (strict size/format limits enforced in avatarService).
 CREATE TABLE IF NOT EXISTS avatar_media (participantId TEXT PRIMARY KEY, data BLOB NOT NULL, mime TEXT NOT NULL);
 `)
 // Migrations for databases created before these columns existed (safe on fresh DBs).
 try { db.exec('ALTER TABLE participants ADD COLUMN active INTEGER NOT NULL DEFAULT 1') } catch { /* Existing local DB already has active column. */ }
 try { db.exec('ALTER TABLE participants ADD COLUMN avatar TEXT NOT NULL DEFAULT \'nova\'') } catch { /* Existing local DB already has avatar column. */ }
 try { db.exec('ALTER TABLE participants ADD COLUMN pinHash TEXT NOT NULL DEFAULT \'\'') } catch { /* Existing local DB already has pinHash column. */ }
 try { db.exec('ALTER TABLE avatar_media ADD COLUMN updatedAt INTEGER NOT NULL DEFAULT 0') } catch { /* Existing local DB already has updatedAt column. */ }
 // Identifier matching is case-insensitive: a case-folded partial unique index keeps
 // join idempotent at the database level even across differently-cased duplicates.
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS participants_active_employee_nocase_unique ON participants(lower(employeeId)) WHERE active = 1')
 try { db.exec('DROP INDEX IF EXISTS participants_active_employee_unique') } catch { /* Index never existed on fresh DBs. */ }
 if (!db.prepare('SELECT value FROM settings WHERE key=?').get('event')) db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run('event', JSON.stringify(initialEventState()))
 if (!db.prepare('SELECT value FROM settings WHERE key=?').get('wins')) db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run('wins', '[]')

export const getEvent = () => JSON.parse((db.prepare('SELECT value FROM settings WHERE key=?').get('event') as { value: string }).value)
 export const putEvent = (event: unknown) => db.prepare('UPDATE settings SET value=? WHERE key=?').run(JSON.stringify(event), 'event')
 export const getSetting = <T>(key: string, fallback: T): T => {
 const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key) as { value: string } | undefined
 return row ? JSON.parse(row.value) as T : fallback
 }
 export const putSetting = (key: string, value: unknown) => db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value))
 export const allParticipants = () => db.prepare(`
 SELECT p.*, COALESCE(bw.lineCount, 0) AS lines, am.updatedAt AS avatarUpdatedAt, CASE WHEN am.participantId IS NOT NULL THEN 1 ELSE 0 END AS hasPhoto
 FROM participants p
 LEFT JOIN (SELECT participantId, COUNT(*) AS lineCount FROM bingo_wins GROUP BY participantId) bw
 ON bw.participantId = p.id
 LEFT JOIN (SELECT participantId, updatedAt FROM avatar_media) am
 ON am.participantId = p.id
 WHERE p.active=1
 ORDER BY p.joinedAt
`).all().map(({ pinHash: _pinHash, hasPhoto, avatarUpdatedAt, ...p }: any) => ({ ...p, avatar: hasPhoto ? 'custom' : p.avatar, avatarUrl: hasPhoto ? `/api/avatar/${p.id}?v=${avatarUpdatedAt || 0}` : null, simulated: Boolean(p.simulated), submitted: false }))
 export const getParticipant = (id: string) => {
 const row = db.prepare(`
  SELECT p.*, COALESCE(bw.lineCount, 0) AS lines
  FROM participants p
  LEFT JOIN (SELECT participantId, COUNT(*) AS lineCount FROM bingo_wins GROUP BY participantId) bw
  ON bw.participantId = p.id
  WHERE p.active=1 AND p.id=?
 `).get(id) as any
 if (!row) return undefined
 const { pinHash: _pinHash, ...p } = row
 return { ...p, simulated: Boolean(p.simulated), submitted: false }
 }
 export const getParticipantCount = () => (db.prepare('SELECT COUNT(*) AS n FROM participants WHERE active=1').get() as { n: number }).n
 export const getSimulatedCount = () => (db.prepare('SELECT COUNT(*) AS n FROM participants WHERE active=1 AND simulated=1').get() as { n: number }).n
 export const getParticipantRank = (p: { score: number; responseMs: number; joinedAt: number }) => (
 db.prepare('SELECT COUNT(*) + 1 AS r FROM participants WHERE active=1 AND (score > ? OR (score = ? AND responseMs < ?) OR (score = ? AND responseMs = ? AND joinedAt < ?))')
  .get(p.score, p.score, p.responseMs, p.score, p.responseMs, p.joinedAt) as { r: number }
 ).r
 export const getAnswerCount = (qid: string) => (db.prepare('SELECT COUNT(*) AS n FROM answers WHERE questionId=?').get(qid) as { n: number }).n
 export const listPlayedQuestionIds = () => (db.prepare('SELECT DISTINCT questionId FROM answers').all() as { questionId: string }[]).map(r => r.questionId)
 export const getUnansweredParticipants = (qid: string) => db.prepare(`
 SELECT p.*, COALESCE(bw.lineCount, 0) AS lines
 FROM participants p
 LEFT JOIN (SELECT participantId, COUNT(*) AS lineCount FROM bingo_wins GROUP BY participantId) bw
 ON bw.participantId = p.id
 WHERE p.active=1 AND NOT EXISTS (SELECT 1 FROM answers a WHERE a.participantId=p.id AND a.questionId=?)
`).all(qid).map((p: any) => ({ ...p, simulated: Boolean(p.simulated), submitted: false }))
 export const getParticipantByEmployee = (employeeId: string) => db.prepare('SELECT * FROM participants WHERE active=1 AND lower(employeeId)=lower(?)').get(employeeId) as any
 export const getPlayer = (id: string) => {
 const participant = getParticipant(id)
 const row = db.prepare('SELECT cells,lines FROM boards WHERE participantId=?').get(id) as { cells: string; lines: string } | undefined
 return participant && row ? { participant, board: { cells: JSON.parse(row.cells) as Cell[] }, completedLines: JSON.parse(row.lines) as number[] } : null
 }
 export const saveBoard = (id: string, cells: Cell[], lines: number[]) => db.prepare('INSERT INTO boards(participantId,cells,lines) VALUES(?,?,?) ON CONFLICT(participantId) DO UPDATE SET cells=excluded.cells, lines=excluded.lines').run(id, JSON.stringify(cells), JSON.stringify(lines))
 export const insertParticipant = (p: { id: string; name: string; employeeId: string; simulated: boolean; joinedAt: number }, token: string, cells: Cell[], avatar = 'nova', pinHash = '') => {
 const tx = db.transaction(() => { db.prepare('INSERT INTO participants(id,name,employeeId,simulated,joinedAt,avatar,pinHash) VALUES(?,?,?,?,?,?,?)').run(p.id, p.name, p.employeeId, Number(p.simulated), p.joinedAt, avatar, pinHash); db.prepare('INSERT INTO sessions(token,participantId) VALUES(?,?)').run(token, p.id); saveBoard(p.id, cells, []) })
 tx()
 }
 export const updateParticipantPin = (id: string, pinHash: string) => db.prepare('UPDATE participants SET pinHash=? WHERE id=?').run(pinHash, id)
 export const participantForToken = (token: string) => db.prepare('SELECT participantId FROM sessions WHERE token=?').get(token) as { participantId: string } | undefined
 export const getSessionByParticipant = (participantId: string) => db.prepare('SELECT token,participantId FROM sessions WHERE participantId=?').get(participantId) as { token: string; participantId: string } | undefined
 /** One active session per participant: replace the stored token (safe takeover by a new browser/session). */
 export const upsertSession = (token: string, participantId: string) => db.prepare('INSERT INTO sessions(token,participantId) VALUES(?,?) ON CONFLICT(participantId) DO UPDATE SET token=excluded.token').run(token, participantId)
 export const getAnswer = (pid: string, qid: string) => db.prepare('SELECT * FROM answers WHERE participantId=? AND questionId=?').get(pid, qid) as any
 export const hasAnswer = (pid: string, qid: string) => Boolean(db.prepare('SELECT 1 FROM answers WHERE participantId=? AND questionId=?').get(pid, qid))
 export const putAnswer = (a: any) => db.prepare('INSERT INTO answers(participantId,questionId,choice,submittedAt,responseMs,correct,baseScore,streakBonus,earned) VALUES(?,?,?,?,?,?,?,?,?)').run(a.participantId, a.questionId, a.choice, a.submittedAt, a.responseMs, Number(a.correct), a.baseScore, a.streakBonus, a.earned)
 export const updateScore = (id: string, score: number, streak: number, responseMs: number, correctCount: number) => db.prepare('UPDATE participants SET score=?,streak=?,responseMs=?,correctCount=? WHERE id=?').run(score, streak, responseMs, correctCount, id)
 export const listAnswers = (qid: string) => db.prepare('SELECT * FROM answers WHERE questionId=?').all(qid) as any[]
 export const getLines = (id: string) => (db.prepare('SELECT lineIndex FROM bingo_wins WHERE participantId=?').all(id) as { lineIndex: number }[]).map(x => x.lineIndex)
 export const addLine = (id: string, line: number, at: number) => db.prepare('INSERT OR IGNORE INTO bingo_wins(participantId,lineIndex,at) VALUES(?,?,?)').run(id, line, at)
 export const listWins = () => db.prepare(`
 SELECT bw.participantId, bw.lineIndex, bw.at, COALESCE(p.name, 'Unknown') AS name
 FROM bingo_wins bw
 LEFT JOIN participants p ON p.id = bw.participantId AND p.active = 1
 ORDER BY bw.at
`).all() as { participantId: string; lineIndex: number; at: number; name: string }[]
 export const clearGame = () => {
 const tx = db.transaction(() => { db.exec('DELETE FROM answers; DELETE FROM bingo_wins; DELETE FROM boards; DELETE FROM sessions; DELETE FROM participants; DELETE FROM avatar_media;'); putSetting('wins', []); putEvent(initialEventState()) })
 tx()
 }
 export const deactivateParticipant = (id: string) => db.prepare('UPDATE participants SET active=0 WHERE id=?').run(id)
 export const deleteAvatarMedia = (id: string) => db.prepare('DELETE FROM avatar_media WHERE participantId=?').run(id)
 export const setParticipantAvatar = (id: string, avatar: string) => db.prepare('UPDATE participants SET avatar=? WHERE id=?').run(avatar, id)

/** Participant photo avatars (demo-only; strict limits enforced by the service before storage). */
 export const saveAvatarMedia = (participantId: string, data: Buffer, mime: string) => db.prepare('INSERT INTO avatar_media(participantId,data,mime,updatedAt) VALUES(?,?,?,?) ON CONFLICT(participantId) DO UPDATE SET data=excluded.data, mime=excluded.mime, updatedAt=excluded.updatedAt').run(participantId, data, mime, Date.now())
 export const getAvatarMedia = (participantId: string) => db.prepare('SELECT data,mime,updatedAt FROM avatar_media WHERE participantId=?').get(participantId) as { data: Buffer; mime: string; updatedAt: number } | undefined

/* ============================================================
 Presenter / question catalog (authoritative, host-editable)
 ============================================================ */
 export interface PresenterRow { id: string; name: string; title: string; orderIdx: number }
 export interface QuestionRow { id: string; number: number; presenterId: string; text: string; choices: string[]; correctIndex: number; explanation: string; timeLimit: number; maxScore: number; orderIdx: number }

/** Seed the default 8 presenters / 24 questions exactly once (idempotent on restart). */
 export const seedCatalogIfEmpty = () => {
 const presentersCount = (db.prepare('SELECT COUNT(*) AS n FROM presenters').get() as { n: number }).n
 if (presentersCount > 0) return
 const tx = db.transaction(() => {
 for (const p of SEED_PRESENTERS) db.prepare('INSERT INTO presenters(id,name,title,orderIdx) VALUES(?,?,?,?)').run(p.id, p.name, p.title, p.order)
 for (const q of SEED_QUESTIONS) db.prepare('INSERT INTO questions(id,number,presenterId,text,choices,correctIndex,explanation,timeLimit,maxScore,orderIdx) VALUES(?,?,?,?,?,?,?,?,?,?)').run(q.id, q.number, q.presenterId, q.text, JSON.stringify(q.choices), q.correctIndex, q.explanation, q.timeLimit, q.maxScore, q.orderIdx)
 })
 tx()
 }
 seedCatalogIfEmpty()

export const listPresenters = (): PresenterRow[] => db.prepare('SELECT * FROM presenters ORDER BY orderIdx, id').all() as PresenterRow[]
 export const getPresenter = (id: string) => db.prepare('SELECT * FROM presenters WHERE id=?').get(id) as PresenterRow | undefined
 export const listQuestions = (): QuestionRow[] => (db.prepare('SELECT * FROM questions ORDER BY orderIdx, number').all() as any[]).map(q => ({ ...q, choices: JSON.parse(q.choices) as string[] }))
 export const getQuestion = (id: string) => { const q = db.prepare('SELECT * FROM questions WHERE id=?').get(id) as any; return q ? { ...q, choices: JSON.parse(q.choices) as string[] } : undefined }
 export const questionsOfPresenter = (presenterId: string) => listQuestions().filter(q => q.presenterId === presenterId)
 export const upsertPresenter = (id: string | null, name: string, title: string, orderIdx: number) => {
 // INSERT for new presenters; on conflict (update) the name/title change but the
 // order position is preserved — ordering changes only happen through reordering.
 db.prepare('INSERT INTO presenters(id,name,title,orderIdx) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, title=excluded.title').run(id, name, title, orderIdx)
 }
 export const deletePresenter = (id: string) => db.prepare('DELETE FROM presenters WHERE id=?').run(id)
 export const upsertQuestion = (q: { id: string; number: number; presenterId: string; text: string; choices: string[]; correctIndex: number; explanation: string; timeLimit: number; maxScore: number; orderIdx: number }) => db.prepare('INSERT INTO questions(id,number,presenterId,text,choices,correctIndex,explanation,timeLimit,maxScore,orderIdx) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET number=excluded.number, presenterId=excluded.presenterId, text=excluded.text, choices=excluded.choices, correctIndex=excluded.correctIndex, explanation=excluded.explanation, timeLimit=excluded.timeLimit, maxScore=excluded.maxScore, orderIdx=excluded.orderIdx').run(q.id, q.number, q.presenterId, q.text, JSON.stringify(q.choices), q.correctIndex, q.explanation, q.timeLimit, q.maxScore, q.orderIdx)
 export const deleteQuestion = (id: string) => db.prepare('DELETE FROM questions WHERE id=?').run(id)
 export const swapQuestionOrder = (a: string, b: string) => {
 const tx = db.transaction(() => { const ra = db.prepare('SELECT orderIdx FROM questions WHERE id=?').get(a) as { orderIdx: number }; const rb = db.prepare('SELECT orderIdx FROM questions WHERE id=?').get(b) as { orderIdx: number }; db.prepare('UPDATE questions SET orderIdx=? WHERE id=?').run(rb.orderIdx, a); db.prepare('UPDATE questions SET orderIdx=? WHERE id=?').run(ra.orderIdx, b) })
 tx()
 }
 export const maxQuestionNumber = () => (db.prepare('SELECT MAX(number) AS n FROM questions').get() as { n: number | null }).n ?? 0
 export const maxPresenterOrder = () => (db.prepare('SELECT MAX(orderIdx) AS n FROM presenters').get() as { n: number | null }).n ?? 0
 export const maxQuestionOrderInPresenter = (presenterId: string) => (db.prepare('SELECT MAX(orderIdx) AS n FROM questions WHERE presenterId=?').get(presenterId) as { n: number | null }).n ?? 0
