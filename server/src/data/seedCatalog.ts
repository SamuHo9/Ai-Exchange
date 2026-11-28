/**
 * Default AI Exchange 2026 content catalog (8 presenters × 3 questions = 24).
 * This is the SEED for the authoritative SQLite catalog: it is written to the
 * database exactly once (when the catalog is empty) and never re-applied, so
 * host edits survive restarts. Kept server-side so the client no longer
 * depends on a hard-coded content file.
 */
 export const SEED_PRESENTERS = [
 { id: 'p1', name: 'Maya Chen', title: 'Generative AI Basics', order: 1 },
 { id: 'p2', name: 'Daniel Okafor', title: 'Responsible AI', order: 2 },
 { id: 'p3', name: 'Priya Nair', title: 'AI in Manufacturing', order: 3 },
 { id: 'p4', name: 'Luca Romano', title: 'Predictive Maintenance', order: 4 },
 { id: 'p5', name: 'Aisha Rahman', title: 'Computer Vision', order: 5 },
 { id: 'p6', name: 'Ethan Brooks', title: 'Microsoft Copilot', order: 6 },
 { id: 'p7', name: 'Sofia García', title: 'Retrieval-Augmented Generation', order: 7 },
 { id: 'p8', name: 'Noah Kim', title: 'AI Agents', order: 8 },
 ]

interface SeedQuestion { id: string; number: number; presenterId: string; text: string; choices: string[]; correctIndex: number; explanation: string; timeLimit: number; maxScore: number; orderIdx: number }

const topics: [string, string[], number, string][] = [
 ['Which approach creates new text or images from learned patterns?', ['Generative AI', 'Robotic process automation', 'Data warehousing', 'Network routing'], 0, 'Generative AI learns patterns in data to create new content.'],
 ['What is a prompt in a generative AI tool?', ['An instruction or input', 'A type of database', 'A network cable', 'A model update'], 0, 'A prompt guides the model toward a useful response.'],
 ['What does an AI model learn during training?', ['Patterns in example data', 'A fixed list of every future answer', 'The user’s password', 'The screen resolution'], 0, 'Models identify statistical patterns in training examples.'],
 ['Which practice supports responsible AI?', ['Checking outputs for bias', 'Hiding model limitations', 'Using any data without review', 'Removing human oversight'], 0, 'Regular review helps identify unfair or harmful outcomes.'],
 ['What is a good human role in a high-impact AI decision?', ['Review and take accountability', 'Accept every output automatically', 'Disable audit trails', 'Avoid checking data quality'], 0, 'People should remain accountable for consequential decisions.'],
 ['Why should AI use be transparent?', ['People can understand when AI is involved', 'It makes models infallible', 'It removes the need for testing', 'It guarantees faster hardware'], 0, 'Transparency helps build trust and supports informed use.'],
 ['How can AI help a factory line?', ['Detect quality issues from sensor data', 'Replace all safety procedures', 'Remove product tracking', 'Stop collecting measurements'], 0, 'AI can spot patterns that indicate defects or process drift.'],
 ['What is a digital twin often used for?', ['A virtual representation of a physical system', 'A second employee account', 'A backup keyboard', 'A text-only chatbot'], 0, 'A digital twin mirrors a real asset or process for analysis.'],
 ['What is a benefit of AI-assisted inspection?', ['Consistent identification of visual defects', 'No need for validated cameras', 'Guaranteed zero false alarms', 'Automatic equipment repair'], 0, 'Computer vision can consistently flag likely defects for review.'],
 ['What does predictive maintenance estimate?', ['The likelihood of future equipment failure', 'The exact color of a machine', 'Employee leave balances', 'A product’s marketing budget'], 0, 'It uses data to identify failure risk before breakdown.'],
 ['Which data can help predict machine wear?', ['Vibration and temperature readings', 'Office wall colors', 'Unrelated meeting notes', 'Screen brightness'], 0, 'Sensor signals such as vibration and temperature reveal equipment condition.'],
 ['What is a useful outcome of predictive maintenance?', ['Plan service before an unexpected failure', 'Eliminate all maintenance forever', 'Ignore unusual readings', 'Replace every machine monthly'], 0, 'Planning service early can reduce unplanned downtime.'],
 ['What does computer vision help a system interpret?', ['Images and video', 'Only spreadsheet formulas', 'Sound waves only', 'Network passwords'], 0, 'Computer vision extracts useful information from visual inputs.'],
 ['Why is representative image data important?', ['It can improve performance across groups and conditions', 'It makes testing unnecessary', 'It guarantees perfect accuracy', 'It reduces image resolution to zero'], 0, 'Representative data helps avoid gaps in performance.'],
 ['What is an object detection model designed to do?', ['Locate and label objects in an image', 'Translate a database schema', 'Schedule a calendar', 'Compress an audio file'], 0, 'Object detection predicts object classes and their locations.'],
 ['Microsoft Copilot is best described as what?', ['An AI assistant integrated into work tools', 'A replacement for every business process', 'A hardware graphics card', 'A local file format'], 0, 'Copilot experiences assist people in supported work applications.'],
 ['What should you do before sharing AI-generated work?', ['Review accuracy and sensitive information', 'Assume every claim is verified', 'Share confidential inputs publicly', 'Skip human review'], 0, 'Review is important because generated content can be inaccurate.'],
 ['Which input usually makes an AI request more useful?', ['Clear context and a specific goal', 'A vague one-word prompt only', 'Unrelated personal data', 'No task description'], 0, 'Specific context and goals help guide the response.'],
 ['What does retrieval-augmented generation (RAG) add?', ['Relevant retrieved information to a model prompt', 'A faster monitor', 'A replacement for all source documents', 'A guaranteed correct answer'], 0, 'RAG retrieves relevant content to ground a generated response.'],
 ['Why can RAG help with internal knowledge?', ['It can ground responses in selected source documents', 'It automatically approves every document', 'It removes access controls by default', 'It stops data from changing'], 0, 'Retrieval can provide context from an approved knowledge collection.'],
 ['What is an important RAG quality check?', ['Verify the cited source supports the answer', 'Hide the sources', 'Use unrelated documents', 'Remove document permissions'], 0, 'Retrieved sources should be checked for relevance and support.'],
 ['What is an AI agent commonly designed to do?', ['Work toward a goal using tools and steps', 'Only display a static image', 'Replace the network switch', 'Store a paper form'], 0, 'Agents can plan steps and use tools within defined boundaries.'],
 ['Why should an AI agent have clear permissions?', ['To limit actions to an approved scope', 'To let it access everything', 'To avoid logging activity', 'To remove human review in all cases'], 0, 'Least-privilege access reduces unintended actions.'],
 ['What is a sensible safeguard for an agent taking actions?', ['Require confirmation for sensitive actions', 'Allow unreviewed financial transfers', 'Disable all error handling', 'Ignore tool results'], 0, 'Confirmation gates are useful for consequential operations.'],
 ]

export const SEED_QUESTIONS: SeedQuestion[] = topics.map((row, i) => ({ id: `q${i + 1}`, number: i + 1, presenterId: `p${Math.floor(i / 3) + 1}`, text: row[0], choices: row[1], correctIndex: row[2], explanation: row[3], timeLimit: 20, maxScore: 1000, orderIdx: i + 1 }))
