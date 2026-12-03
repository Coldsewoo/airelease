import { isCancel, select } from '@clack/prompts'
import { listModels as listClaudeModels } from '../utils/anthropic.js'
import { getConfig, getProviderEnv, setConfigs } from '../utils/config.js'
import { KnownError } from '../utils/error.js'
import { listModels as listOpenAIModels } from '../utils/openai.js'

export async function manageModels(mode: 'models' | 'model', provider?: string) {
  if (mode === 'model' && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new KnownError(
      'Model selection requires an interactive terminal. Use `airelease config models` and `airelease config set model=<id>` instead.',
    )
  }

  const config = await getConfig({ ...getProviderEnv(), api_provider: provider }, true)
  const isClaude = config.api_provider === 'anthropic'
  const keyName = isClaude ? 'ANTHROPIC_API_KEY' : 'OPENAI_KEY'
  const apiKey = config[keyName]
  if (!apiKey) {
    throw new KnownError(`Set a valid ${keyName} before listing ${config.api_provider} models.`)
  }

  const list = isClaude ? listClaudeModels : listOpenAIModels
  const models = await list(apiKey, config.timeout ?? 60_000)
  if (!models.length) {
    throw new KnownError(
      `No candidate text-generation models were found for ${config.api_provider}.`,
    )
  }
  if (mode === 'models') {
    for (const { id, label } of models) {
      const description = label === id ? id : `${id}  ${label}`
      console.log(`${description}${id === config.model ? ' (current)' : ''}`)
    }
    return
  }

  const selected = await select({
    message: `Select a release-note model for ${config.api_provider}`,
    options: models.map(({ id, label }) => ({
      value: id,
      label,
      hint: id === config.model ? 'current' : label === id ? undefined : id,
    })),
    initialValue: models.some(({ id }) => id === config.model) ? config.model : undefined,
  })
  if (isCancel(selected)) return

  await setConfigs([['model', selected]], config.api_provider)
  console.log(`Saved ${selected} for ${config.api_provider}.`)
}
