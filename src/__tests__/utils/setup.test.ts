import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { password, select } from '@clack/prompts'
import { loadModelOptions, selectReleaseModel } from '../../command/models.js'
import { runSetup, showConfigStatus } from '../../command/setup.js'
import { getProviderSettings, setConfigs } from '../../utils/config.js'
import { ProviderApiError } from '../../utils/provider-http.js'

vi.mock('@clack/prompts', () => ({
  isCancel: (value: unknown) => typeof value === 'symbol',
  password: vi.fn(),
  select: vi.fn(),
}))
vi.mock('../../command/models.js', () => ({
  loadModelOptions: vi.fn(),
  selectReleaseModel: vi.fn(),
}))
vi.mock('../../utils/config.js', () => ({
  getProviderSettings: vi.fn(),
  providerLabels: { openai: 'OpenAI', anthropic: 'Claude (Anthropic)' },
  setConfigs: vi.fn(),
}))

const missingKey = {
  provider: 'openai',
  apiKey: undefined,
  keyName: 'OPENAI_KEY',
  hasEnvKey: false,
  model: 'gpt-4o',
  hasSavedModel: false,
  timeout: 60_000,
} as const
const models = [{ id: 'gpt-5.4', label: 'GPT-5.4' }]
const tty = [process.stdin, process.stdout]
const ttyDescriptors = tty.map((stream) => Object.getOwnPropertyDescriptor(stream, 'isTTY'))

beforeEach(() => {
  tty.forEach((stream) =>
    Object.defineProperty(stream, 'isTTY', { configurable: true, value: true }),
  )
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.mocked(getProviderSettings).mockResolvedValue(missingKey)
  vi.mocked(select).mockResolvedValue('openai')
  vi.mocked(password).mockResolvedValue('sk-fake-with-q')
  vi.mocked(loadModelOptions).mockResolvedValue(models)
  vi.mocked(selectReleaseModel).mockResolvedValue('gpt-5.4')
})

afterEach(() => {
  tty.forEach((stream, i) => {
    const descriptor = ttyDescriptors[i]
    if (descriptor) Object.defineProperty(stream, 'isTTY', descriptor)
    else Reflect.deleteProperty(stream, 'isTTY')
  })
  vi.restoreAllMocks()
})

describe('config setup', () => {
  it('shows an actionable, read-only status without printing key material', async () => {
    vi.mocked(getProviderSettings).mockResolvedValueOnce({
      ...missingKey,
      apiKey: 'sk-never-print',
      hasEnvKey: true,
    })
    await showConfigStatus()
    const output = vi.mocked(console.log).mock.calls.flat().join('\n')
    expect(output).toContain('API key   Set in this shell')
    expect(output).toContain('air config setup')
    expect(output).not.toContain('sk-never-print')
    expect(loadModelOptions).not.toHaveBeenCalled()
    expect(setConfigs).not.toHaveBeenCalled()
  })

  it('saves a new key, provider, and model together once setup finishes', async () => {
    await runSetup()
    expect(loadModelOptions).toHaveBeenCalledWith('openai', 'sk-fake-with-q', 60_000)
    expect(setConfigs).toHaveBeenCalledExactlyOnceWith([
      ['api_provider', 'openai'],
      ['model', 'gpt-5.4'],
      ['OPENAI_KEY', 'sk-fake-with-q'],
    ])
    expect(vi.mocked(console.log).mock.calls.flat().join('\n')).not.toContain('sk-fake-with-q')
  })

  it('reuses an environment key without prompting or saving it', async () => {
    vi.mocked(getProviderSettings).mockResolvedValueOnce({
      ...missingKey,
      apiKey: 'sk-environment-fake',
      hasEnvKey: true,
    })
    await runSetup()
    expect(password).not.toHaveBeenCalled()
    expect(setConfigs).toHaveBeenCalledExactlyOnceWith([
      ['api_provider', 'openai'],
      ['model', 'gpt-5.4'],
    ])
  })

  it('keeps an existing saved key when the user submits a blank prompt', async () => {
    vi.mocked(getProviderSettings).mockResolvedValueOnce({
      ...missingKey,
      apiKey: 'sk-already-saved',
    })
    vi.mocked(password).mockResolvedValueOnce('   ')
    await runSetup()
    expect(password).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('Press Enter to keep it'),
      }),
    )
    expect(loadModelOptions).toHaveBeenCalledWith('openai', 'sk-already-saved', 60_000)
    expect(setConfigs).toHaveBeenCalledExactlyOnceWith([
      ['api_provider', 'openai'],
      ['model', 'gpt-5.4'],
    ])
  })

  it('checks and saves a new key instead of the previously saved key', async () => {
    vi.mocked(getProviderSettings).mockResolvedValueOnce({
      ...missingKey,
      apiKey: 'sk-already-saved',
    })
    vi.mocked(password).mockResolvedValueOnce('sk-replacement')
    await runSetup()
    expect(loadModelOptions).toHaveBeenCalledExactlyOnceWith('openai', 'sk-replacement', 60_000)
    expect(setConfigs).toHaveBeenCalledExactlyOnceWith([
      ['api_provider', 'openai'],
      ['model', 'gpt-5.4'],
      ['OPENAI_KEY', 'sk-replacement'],
    ])
  })

  it('lets the user replace a rejected saved key inside setup', async () => {
    vi.mocked(getProviderSettings).mockResolvedValueOnce({ ...missingKey, apiKey: 'sk-rejected' })
    vi.mocked(password).mockResolvedValueOnce('')
    vi.mocked(loadModelOptions).mockRejectedValueOnce(new ProviderApiError(401, 'sk-rejected'))
    await runSetup()
    expect(loadModelOptions).toHaveBeenNthCalledWith(2, 'openai', 'sk-fake-with-q', 60_000)
    expect(setConfigs).toHaveBeenCalledOnce()
    expect(vi.mocked(console.log).mock.calls.flat().join('\n')).not.toContain('sk-rejected')
  })

  it('does not overwrite stored settings when the user exits model selection', async () => {
    vi.mocked(selectReleaseModel).mockResolvedValueOnce(undefined)
    await runSetup()
    expect(setConfigs).not.toHaveBeenCalled()
    expect(console.log).toHaveBeenCalledWith('Setup cancelled. No settings changed.')
  })

  it('does not replace an environment key with a saved key that would never be used', async () => {
    vi.mocked(getProviderSettings).mockResolvedValueOnce({
      ...missingKey,
      apiKey: 'sk-rejected',
      hasEnvKey: true,
    })
    vi.mocked(loadModelOptions).mockRejectedValueOnce(new ProviderApiError(403, 'Denied'))
    await expect(runSetup()).rejects.toThrow('Update or unset')
    expect(password).not.toHaveBeenCalled()
    expect(setConfigs).not.toHaveBeenCalled()
  })
})
