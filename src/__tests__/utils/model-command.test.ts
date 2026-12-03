import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { select } from '@clack/prompts'
import { manageModels } from '../../command/models.js'
import { listModels } from '../../utils/anthropic.js'
import { getConfig, setConfigs } from '../../utils/config.js'
import { listModels as listOpenAIModels } from '../../utils/openai.js'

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
const rowsDescriptor = Object.getOwnPropertyDescriptor(process.stdout, 'rows')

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
    { id: 'claude-one-20261021', label: 'Claude One (Snapshot)' },
    { id: 'claude-two', label: 'Claude Two' },
  ])
})

afterEach(() => {
  tty.forEach((stream, index) => {
    const descriptor = descriptors[index]
    if (descriptor) Object.defineProperty(stream, 'isTTY', descriptor)
    else Reflect.deleteProperty(stream, 'isTTY')
  })
  if (rowsDescriptor) Object.defineProperty(process.stdout, 'rows', rowsDescriptor)
  else Reflect.deleteProperty(process.stdout, 'rows')
  vi.restoreAllMocks()
})

describe('model config commands', () => {
  it('lists model candidates without saving a config change', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await manageModels('models')
    expect(log.mock.calls.flat()).toEqual([
      'claude-one  Claude One (current)',
      'claude-two  Claude Two',
    ])
    expect(setConfigs).not.toHaveBeenCalled()
  })

  it('only lists standard OpenAI models and keeps mainstream variants', async () => {
    vi.mocked(getConfig).mockResolvedValueOnce({
      api_provider: 'openai',
      model: 'gpt-5.4',
      OPENAI_KEY: 'sk-fake',
      ANTHROPIC_API_KEY: '',
      locale: 'en',
      editor: 'vi',
      timeout: 60_000,
    })
    vi.mocked(listOpenAIModels).mockResolvedValueOnce(
      ['gpt-5.4', 'gpt-5.4-mini', 'gpt-5.4-2026-03-05', 'gpt-5.4-preview', 'ft:gpt-4o:custom'].map(
        (id) => ({ id, label: id }),
      ),
    )
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await manageModels('models', 'openai')
    expect(log.mock.calls.flat()).toEqual(['gpt-5.4 (current)', 'gpt-5.4-mini'])
  })

  it('offers direct configuration when the provider only lists dated models', async () => {
    vi.mocked(listModels).mockResolvedValueOnce([
      { id: 'claude-one-20261021', label: 'Claude One' },
    ])
    await expect(manageModels('models')).rejects.toThrow('airelease config set model=<id>')
    expect(setConfigs).not.toHaveBeenCalled()
  })

  it('saves the selection for the selected provider only', async () => {
    tty.forEach((stream) =>
      Object.defineProperty(stream, 'isTTY', { configurable: true, value: true }),
    )
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.mocked(select).mockResolvedValue('claude-two')
    Object.defineProperty(process.stdout, 'rows', { configurable: true, value: 24 })
    await manageModels('model', 'anthropic')
    expect(select).toHaveBeenCalledWith(
      expect.objectContaining({
        initialValue: 'claude-one',
        maxItems: 8,
        options: [
          { value: 'claude-one', label: 'Claude One', hint: 'current' },
          { value: 'claude-two', label: 'Claude Two', hint: 'claude-two' },
        ],
      }),
    )
    expect(setConfigs).toHaveBeenCalledWith([['model', 'claude-two']], 'anthropic')
  })

  it('shrinks the picker for short terminals and leaves settings unchanged on cancel', async () => {
    tty.forEach((stream) =>
      Object.defineProperty(stream, 'isTTY', { configurable: true, value: true }),
    )
    vi.mocked(select).mockResolvedValue(Symbol('cancel'))
    Object.defineProperty(process.stdout, 'rows', { configurable: true, value: 10 })
    await manageModels('model', 'anthropic')
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ maxItems: 6 }))
    expect(setConfigs).not.toHaveBeenCalled()
  })

  it.each([
    ['q', 'q'],
    ['escape', '\x1b'],
  ])('cancels with %s and removes its key handler', async (name, input) => {
    tty.forEach((stream) =>
      Object.defineProperty(stream, 'isTTY', { configurable: true, value: true }),
    )
    const previousListeners = process.stdin.listenerCount('keypress')
    vi.mocked(select).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          const simulateClackCancel = (key: string) => {
            if (key !== '\x03') return
            process.stdin.off('keypress', simulateClackCancel)
            resolve(Symbol('cancel'))
          }
          process.stdin.on('keypress', simulateClackCancel)
          queueMicrotask(() => process.stdin.emit('keypress', input, { name }))
        }),
    )
    await manageModels('model', 'anthropic')
    expect(setConfigs).not.toHaveBeenCalled()
    expect(process.stdin.listenerCount('keypress')).toBe(previousListeners)
  })
})
