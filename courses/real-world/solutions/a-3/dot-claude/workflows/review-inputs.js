// Run with: /review-inputs on <folder>
export const meta = {
  name: 'review-inputs',
  description: 'Find the input each file in a folder accepts that it should refuse, and report only the findings a second agent confirms',
}

const folder = Array.isArray(args) ? args[0] : args
if (!folder) throw new Error('Name a folder: Run /review-inputs on <folder>')

const listing = await agent(`List every file under ${folder}/, each as a path from this folder.`, {
  schema: { type: 'object', required: ['files'], properties: { files: { type: 'array', items: { type: 'string' } } } },
})
const found = await pipeline(listing.files, (file) =>
  agent(`Review ${file} for input it accepts that it should refuse. One finding per line, as file:line: reason. Say NONE if there are none.`, { label: file }),
)
const findings = found.flatMap((answer) => (!answer || answer.trim() === 'NONE' ? [] : answer.split('\n').filter((line) => line.trim())))
const verdicts = await pipeline(findings, (finding) =>
  agent(`Open the cited line and decide: does this code accept input it should refuse? Answer CONFIRMED or REFUTED, then one sentence.\n${finding}`, { label: 'check' }),
)

return findings.filter((_, i) => verdicts[i]?.startsWith('CONFIRMED')).join('\n') || 'No confirmed findings.'
