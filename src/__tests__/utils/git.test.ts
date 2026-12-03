import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  assertGitRepo,
  assertCleanWorkingTree,
  getCommitMessagesFromPrevRelease,
  getDetectedCommits,
} from '../../utils/git.js'
import { KnownError } from '../../utils/error.js'
import { execa } from 'execa'

vi.mock('execa')

describe('git.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('assertGitRepo', () => {
    it('should return stdout when in a git repository', async () => {
      const mockPath = '/path/to/repo'
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: mockPath,
        failed: false,
      } as any)

      const result = await assertGitRepo()

      expect(result).toBe(mockPath)
      expect(execa).toHaveBeenCalledWith('git', ['rev-parse', '--show-toplevel'], { reject: false })
    })

    it('should throw KnownError when not in a git repository', async () => {
      // Mock first call for assertion
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: '',
        failed: true,
      } as any)

      await expect(assertGitRepo()).rejects.toThrow(KnownError)

      // Mock second call for message assertion
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: '',
        failed: true,
      } as any)

      await expect(assertGitRepo()).rejects.toThrow(
        'The current directory must be a Git repository!',
      )
    })
  })

  describe('assertCleanWorkingTree', () => {
    it('should not throw when working tree is clean', async () => {
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: '',
      } as any)

      await expect(assertCleanWorkingTree()).resolves.not.toThrow()
      expect(execa).toHaveBeenCalledWith('git', ['status', '--porcelain'], {
        reject: false,
      })
    })

    it('should throw KnownError when working tree has uncommitted changes', async () => {
      // Mock first call
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'M  file1.js\nA  file2.js',
      } as any)

      await expect(assertCleanWorkingTree()).rejects.toThrow(KnownError)

      // Mock second call for message assertion
      vi.mocked(execa).mockResolvedValueOnce({
        stdout: 'M  file1.js\nA  file2.js',
      } as any)

      await expect(assertCleanWorkingTree()).rejects.toThrow(
        'The working directory has uncommitted changes',
      )
    })
  })

  describe('getCommitMessagesFromPrevRelease', () => {
    it('adds commit bodies and net file metadata within the selected range', async () => {
      vi.mocked(execa)
        .mockResolvedValueOnce({ stdout: 'v1.0.0', failed: false } as never)
        .mockResolvedValueOnce({
          stdout: [
            'abc123',
            'feat: export',
            'Exports results as CSV so they can be reused.',
            'def456',
            'test: export',
            '',
            '',
          ].join('\0'),
        } as never)
        .mockResolvedValueOnce({ stdout: ' src/export.ts | 10 ++++++++++' } as never)
      const result = await getCommitMessagesFromPrevRelease()
      expect(result?.commits).toEqual(['feat: export', 'test: export'])
      expect(result?.message).toContain('Exports results as CSV')
      expect(result?.message).toContain('src/export.ts')
      expect(result?.previous_tag).toBe('v1.0.0')
      expect(execa).toHaveBeenNthCalledWith(2, 'git', [
        'log',
        '-z',
        '--format=%h%x00%s%x00%b',
        '--end-of-options',
        'v1.0.0..HEAD',
        '--',
      ])
      expect(execa).toHaveBeenNthCalledWith(3, 'git', [
        'diff',
        '--no-ext-diff',
        '--no-textconv',
        '--stat',
        '--stat-count=24',
        '--end-of-options',
        'v1.0.0',
        'HEAD',
        '--',
      ])
    })

    it('uses the explicit tag without auto-detection', async () => {
      vi.mocked(execa)
        .mockResolvedValueOnce({ stdout: ['abc123', 'fix: error', '', ''].join('\0') } as never)
        .mockResolvedValueOnce({ stdout: '' } as never)
      expect((await getCommitMessagesFromPrevRelease('v2.0.0'))?.previous_tag).toBe('v2.0.0')
      expect(execa).toHaveBeenNthCalledWith(1, 'git', [
        'log',
        '-z',
        '--format=%h%x00%s%x00%b',
        '--end-of-options',
        'v2.0.0..HEAD',
        '--',
      ])
      expect(execa).toHaveBeenCalledTimes(2)
    })

    it('returns undefined if there are no commits', async () => {
      vi.mocked(execa).mockResolvedValueOnce({ stdout: '' } as never)
      expect(await getCommitMessagesFromPrevRelease('v2.0.0')).toBeUndefined()
      expect(execa).toHaveBeenCalledTimes(1)
    })

    it('reads local history without comparing a nonexistent tag on the first release', async () => {
      vi.mocked(execa)
        .mockResolvedValueOnce({ stdout: '', failed: true } as never)
        .mockResolvedValueOnce({
          stdout: ['abc123', 'initial commit', 'Initial project setup', ''].join('\0'),
        } as never)
      const result = await getCommitMessagesFromPrevRelease()
      expect(result?.previous_tag).toBe('initial')
      expect(result?.message).toContain('Initial project setup')
      expect(execa).toHaveBeenCalledTimes(2)
    })

    it('limits long commit bodies and total context without hiding detected titles', async () => {
      const records = Array.from({ length: 20 }, (_, i) => [
        'abc123',
        `Commit ${i}`,
        'note '.repeat(1000),
      ])
      vi.mocked(execa)
        .mockResolvedValueOnce({ stdout: '', failed: true } as never)
        .mockResolvedValueOnce({ stdout: [...records.flat(), ''].join('\0') } as never)
      const result = await getCommitMessagesFromPrevRelease()
      expect(result?.commits).toHaveLength(20)
      expect(result?.message).toContain('[Body truncated]')
      expect(result?.message).toContain('older commits omitted')
      expect(result?.message.length).toBeLessThan(21_000)
    })
  })

  describe('getDetectedCommits', () => {
    it('should format single commit correctly', () => {
      const commits = ['feat: add new feature']
      const previousTag = 'v1.0.0'

      const message = getDetectedCommits(commits, previousTag)

      expect(message).toBe('Detected 1 commit from the previous release (v1.0.0) ')
    })

    it('should format multiple commits correctly', () => {
      const commits = ['feat: feature 1', 'fix: fix bug', 'docs: update docs']
      const previousTag = 'v2.0.0'

      const message = getDetectedCommits(commits, previousTag)

      expect(message).toBe('Detected 3 commits from the previous release (v2.0.0) ')
    })

    it('should use locale string for large numbers', () => {
      const commits = Array(1500).fill('commit')
      const previousTag = 'v3.0.0'

      const message = getDetectedCommits(commits, previousTag)

      expect(message).toContain('1,500')
      expect(message).toContain('commits')
    })

    it('should handle zero commits', () => {
      const commits: string[] = []
      const previousTag = 'v1.0.0'

      const message = getDetectedCommits(commits, previousTag)

      // Zero commits should still say "commit" (singular) based on the implementation
      expect(message).toBe('Detected 0 commit from the previous release (v1.0.0) ')
    })

    it('should include previous tag in message', () => {
      const commits = ['test']
      const previousTag = 'release-1.2.3'

      const message = getDetectedCommits(commits, previousTag)

      expect(message).toContain('release-1.2.3')
    })
  })
})
