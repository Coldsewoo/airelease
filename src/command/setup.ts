import { isCancel, password, select } from '@clack/prompts'
import { getProviderSettings, providerLabels, setConfigs } from '../utils/config.js'
import type { Provider } from '../utils/config.js'
import { KnownError } from '../utils/error.js'
import { ProviderApiError } from '../utils/provider-http.js'
import { loadModelOptions, selectReleaseModel } from './models.js'
import { withPromptCancel } from './prompt-cancel.js'

const providers: { value: Provider; label: string }[] = [
  { value: 'openai', label: providerLabels.openai },
  { value: 'anthropic', label: providerLabels.anthropic },
]

const keyPages = {
  openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
}

export async function showConfigStatus() {
  const settings = await getProviderSettings()
  const keyStatus = settings.apiKey
    ? settings.hasEnvKey
      ? 'Set in this shell'
      : 'Saved locally'
    : settings.hasEnvKey
      ? 'Invalid environment key'
      : 'Not set'
  console.log('airelease configuration')
  console.log(`  Provider  ${providerLabels[settings.provider]}`)
  console.log(`  API key   ${keyStatus}`)
  console.log(`  Model     ${settings.model}${settings.hasSavedModel ? '' : ' (default)'}`)
  console.log(
    settings.apiKey && settings.hasSavedModel
      ? '\nNext: run `air patch` in the Git repository you want to release.'
      : '\nNext: run `air config setup` to finish setup.',
  )
}

async function askForKey(provider: Provider, canKeepSavedKey = false) {
  if (!canKeepSavedKey) console.log(`Get an API key at ${keyPages[provider]}`)
  const value = await withPromptCancel(
    password({
      message: canKeepSavedKey
        ? 'API key already saved. Press Enter to keep it or paste a new key (Esc to cancel)'
        : `Paste your ${providerLabels[provider]} API key (hidden; Esc to cancel)`,
      validate: (input) => {
        const key = input?.trim() ?? ''
        if ((canKeepSavedKey && !key) || /^sk-\S+$/.test(key)) return
        return 'Paste an API key that starts with sk-.'
      },
    }),
    false,
  )
  return isCancel(value) ? undefined : (value?.trim() ?? '')
}

const cancelSetup = () => console.log('Setup cancelled. No settings changed.')

export async function runSetup() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new KnownError('Run `air config setup` in an interactive terminal.')
  }

  const active = await getProviderSettings()
  const provider = await withPromptCancel(
    select({
      message: 'Choose an AI provider (q/Esc to cancel)',
      options: providers,
      initialValue: active.provider,
    }),
  )
  if (isCancel(provider)) return cancelSetup()

  const settings = provider === active.provider ? active : await getProviderSettings(provider)
  const envKeyError = () =>
    new KnownError(
      `Update or unset your ${providerLabels[provider]} API key in this shell, then run \`air config setup\` again.`,
    )

  let newKey: string | undefined
  if (settings.hasEnvKey) {
    if (!settings.apiKey) throw envKeyError()
    console.log('Using the API key from your shell.')
  } else {
    const enteredKey = await askForKey(provider, Boolean(settings.apiKey))
    if (enteredKey === undefined) return cancelSetup()
    newKey = enteredKey || undefined
  }
  const key = newKey ?? settings.apiKey
  if (!key) return cancelSetup()

  console.log('Checking the API key and loading models…')
  let models
  try {
    models = await loadModelOptions(provider, key, settings.timeout)
  } catch (error) {
    if (!(error instanceof ProviderApiError) || ![401, 403].includes(error.status)) throw error
    if (settings.hasEnvKey) throw envKeyError()
    if (newKey) throw new KnownError('The API key was not accepted. Run `air config setup` again.')
    console.log('The saved API key was not accepted. Enter a replacement to continue.')
    newKey = await askForKey(provider)
    if (!newKey) return cancelSetup()
    try {
      models = await loadModelOptions(provider, newKey, settings.timeout)
    } catch (replacementError) {
      if (
        replacementError instanceof ProviderApiError &&
        [401, 403].includes(replacementError.status)
      ) {
        throw new KnownError(
          'The replacement API key was not accepted. Run `air config setup` again.',
        )
      }
      throw replacementError
    }
  }

  const model = await selectReleaseModel(
    providerLabels[provider],
    models,
    settings.hasSavedModel ? settings.model : undefined,
  )
  if (!model) return cancelSetup()

  const changes: [string, string][] = [
    ['api_provider', provider],
    ['model', model],
  ]
  if (newKey) changes.push([settings.keyName, newKey])
  await setConfigs(changes)

  console.log(`Setup complete. Using ${providerLabels[provider]} with ${model}.`)
  console.log('Next: run `air patch` in the Git repository you want to release.')
}
