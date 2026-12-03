import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { select } from '@clack/prompts'
import { manageModels } from '../../command/models.js'
import { listModels } from '../../utils/anthropic.js'
import { getConfig, setConfigs } from '../../utils/config.js'

vi.mock('@clack/prompts', () => ({
  select: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
}))
vi.mock('../../utils/anthropic.js', () => ({ listModels: vi.fn() }))
vi.mock('../../utils/openai.js', () => ({ listModels: vi.fn() }))
vi.mock('../../utils/config.js', () => ({
  getConfig: vi.fn(),
  getProviderEnv: () => ({}),
  setConfigs: vi.fn(),
}))

const tty = [process.stdin, process.stdout] as const
const descriptors = tty.map((stream) => Object.getOwnPropertyDescriptor(stream, 'isTTY'))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getConfig).mockResolvedValue({
    api_provider: 'anthropic',
    model: 'claude-one',
    ANTHROPIC_API_KEY: 'sk-fake',
    OPENAI_KEY: '',
    locale: 'en',
    editor: 'vi',
    timeout: 60_000,
  })
  vi.mocked(listModels).mockResolvedValue([
    { id: 'claude-one', label: 'Claude One' },
    { id: 'claude-two', label: 'Claude Two' },
  ])
})

afterEach(() => {
  tty.forEach((stream, index) => {
    const descriptor = descriptors[index]
    if (descriptor) Object.defineProperty(stream, 'isTTY', descriptor)
    else Reflect.deleteProperty(stream, 'isTTY')
  })
  vi.restoreAllMocks()
})

describe('model config commands', () => {
  it('lists model candidates without saving a config change', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await manageModels('models')
    expect(log).toHaveBeenCalledWith('claude-one  Claude One (current)')
    expect(setConfigs).not.toHaveBeenCalled()
  })

  it('saves the selection for the selected provider only', async () => {
    tty.forEach((stream) =>
      Object.defineProperty(stream, 'isTTY', { configurable: true, value: true }),
    )
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.mocked(select).mockResolvedValue('claude-two')
    await manageModels('model', 'anthropic')
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ initialValue: 'claude-one' }))
    expect(setConfigs).toHaveBeenCalledWith([['model', 'claude-two']], 'anthropic')
  })

  it('does not change settings when selection is cancelled', async () => {
    tty.forEach((stream) =>
      Object.defineProperty(stream, 'isTTY', { configurable: true, value: true }),
    )
    vi.mocked(select).mockResolvedValue(Symbol('cancel'))
    await manageModels('model', 'anthropic')
    expect(setConfigs).not.toHaveBeenCalled()
  })
})
