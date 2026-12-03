import { isCancel, select } from '@clack/prompts'
import { listModels as listClaudeModels } from '../utils/anthropic.js'
import { getConfig, getProviderEnv, setConfigs } from '../utils/config.js'
import type { Provider } from '../utils/config.js'
import { KnownError } from '../utils/error.js'
import { listModels as listOpenAIModels } from '../utils/openai.js'
import type { ModelOption } from '../utils/provider-http.js'
import { withPromptCancel } from './prompt-cancel.js'

const snapshotSuffix = /-(?:\d{4}-\d{2}-\d{2}|\d{8})$/
const previewSegment = /(?:^|[-:])(?:preview|experimental)(?:[-:]|$)/i

// Clack reserves at least five rows for options, including its overflow indicators.
const maxVisibleModels = () => Math.min(8, Math.max(5, (process.stdout.rows || 24) - 4))

export async function loadModelOptions(provider: Provider, apiKey: string, timeout: number) {
  const list = provider === 'anthropic' ? listClaudeModels : listOpenAIModels
  const models = (await list(apiKey, timeout)).filter(
    ({ id }) => !id.startsWith('ft:') && !snapshotSuffix.test(id) && !previewSegment.test(id),
  )
  if (!models.length) {
    throw new KnownError(
      `No standard models were found for ${provider}. To use a specific model ID, run \`airelease config set model=<id>\` with that provider active.`,
    )
  }
  return models
}

export async function selectReleaseModel(
  provider: string,
  models: ModelOption[],
  current?: string,
) {
  const selected = await withPromptCancel(
    select({
      message: `Select a release-note model for ${provider} (q/Esc to cancel)`,
      maxItems: maxVisibleModels(),
      options: models.map(({ id, label }) => ({
        value: id,
        label,
        hint: id === current ? 'current' : label === id ? undefined : id,
      })),
      initialValue: models.some(({ id }) => id === current) ? current : undefined,
    }),
  )
  return isCancel(selected) ? undefined : selected
}

export async function manageModels(mode: 'models' | 'model', provider?: string) {
  if (mode === 'model' && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new KnownError(
      'Model selection requires an interactive terminal. Use `airelease config models` and `airelease config set model=<id>` instead.',
    )
  }

  const config = await getConfig({ ...getProviderEnv(), api_provider: provider }, true)
  const keyName = config.api_provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENAI_KEY'
  const apiKey = config[keyName]
  if (!apiKey) {
    throw new KnownError(`Set a valid ${keyName} before listing ${config.api_provider} models.`)
  }

  const models = await loadModelOptions(config.api_provider, apiKey, config.timeout ?? 60_000)
  if (mode === 'models') {
    for (const { id, label } of models) {
      const description = label === id ? id : `${id}  ${label}`
      console.log(`${description}${id === config.model ? ' (current)' : ''}`)
    }
    return
  }

  const selected = await selectReleaseModel(config.api_provider, models, config.model)
  if (!selected) return

  await setConfigs([['model', selected]], config.api_provider)
  console.log(`Saved ${selected} for ${config.api_provider}.`)
}
