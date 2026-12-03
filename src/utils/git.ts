import { execa } from 'execa'
import { KnownError } from './error.js'

export const assertGitRepo = async () => {
  const { stdout, failed } = await execa('git', ['rev-parse', '--show-toplevel'], { reject: false })

  if (failed) {
    throw new KnownError('The current directory must be a Git repository!')
  }

  return stdout
}

export const assertCleanWorkingTree = async () => {
  const { stdout } = await execa('git', ['status', '--porcelain'], {
    reject: false,
  })

  if (stdout) {
    throw new KnownError(
      'The working directory has uncommitted changes. Please commit or stash them.',
    )
  }
}

const getPreviousReleaseTag = async (): Promise<string | null> => {
  const { stdout, failed } = await execa('git', ['describe', '--tags', '--abbrev=0'], {
    reject: false,
  })

  if (failed) {
    // No tags exist yet
    return null
  }

  return stdout
}

export const getCommitMessagesFromPrevRelease = async (targetVersion?: string) => {
  const previousTag = targetVersion ?? (await getPreviousReleaseTag())
  const range = previousTag === null ? [] : [`${previousTag}..HEAD`]
  const { stdout } = await execa('git', [
    'log',
    '-z',
    '--format=%h%x00%s%x00%b',
    '--end-of-options',
    ...range,
    '--',
  ])
  if (!stdout) return

  const fields = stdout.split('\0')
  const subjects: string[] = []
  const evidence: string[] = []
  let size = 0
  let omitted = 0
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const [hash, subject, body] = fields.slice(i, i + 3)
    subjects.push(subject)
    const note = body.trim()
    const details = note.slice(0, 1500)
    const entry = `${hash} ${subject.slice(0, 300)}${details ? `\n${details}` : ''}${note.length > 1500 ? '\n[Body truncated]' : ''}`
    if (!omitted && size + entry.length + 2 <= 20_000) {
      evidence.push(entry)
      size += entry.length + 2
    } else {
      omitted++
    }
  }

  const context = ['Local commits (newest first):', evidence.join('\n\n')]
  if (omitted) context.push(`[${omitted} older commits omitted from model context]`)
  if (previousTag !== null) {
    const { stdout: changedFiles } = await execa('git', [
      'diff',
      '--no-ext-diff',
      '--no-textconv',
      '--stat',
      '--stat-count=24',
      '--end-of-options',
      previousTag,
      'HEAD',
      '--',
    ])
    if (changedFiles)
      context.push(`Net changed files (paths and sizes only):\n${changedFiles.slice(0, 4000)}`)
  }

  return {
    commits: subjects,
    message: context.join('\n\n'),
    previous_tag: previousTag ?? 'initial',
  }
}

export const getDetectedCommits = (commits: string[], previous_tag: string) => {
  return `Detected ${commits.length.toLocaleString()} commit${
    commits.length > 1 ? 's' : ''
  } from the previous release (${previous_tag}) `
}
