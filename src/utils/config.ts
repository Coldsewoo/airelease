import fs from 'fs/promises'
import path from 'path'
import os from 'os'
import ini from 'ini'
import { exec } from 'child_process'
import { promisify } from 'util'
import { fileExists } from './fs.js'
import { KnownError } from './error.js'

export type Provider = 'openai' | 'anthropic'
const modelKey = (provider: Provider) => `model_${provider}` as const
const defaultModels = { openai: 'gpt-4o', anthropic: 'claude-sonnet-4-5-20250929' }

const execAsync = promisify(exec)

const { hasOwnProperty } = Object.prototype
export const hasOwn = (object: unknown, key: PropertyKey) => hasOwnProperty.call(object, key)

const parseAssert = (name: string, condition: any, message: string) => {
  if (!condition) {
    throw new KnownError(`Invalid config property ${name}: ${message}`)
  }
}

// Function to check if a command is available in the system
const isCommandAvailable = async (command: string): Promise<boolean> => {
  try {
    const checkCommand = process.platform === 'win32' ? `where ${command}` : `which ${command}`

    await execAsync(checkCommand)
    return true
  } catch (error) {
    return false
  }
}

// Lists of common editors by platform
export const EDITORS_BY_PLATFORM = {
  darwin: ['vi', 'nano', 'vim', 'nvim', 'emacs', 'code', 'sublime', 'atom', 'pico'],
  win32: ['notepad', 'notepad++', 'atom', 'sublime'],
  linux: ['vi', 'nano', 'vim', 'nvim', 'emacs', 'code', 'gedit', 'kate', 'pico'],
}

// Default to linux editors for any other platform
const COMMON_EDITORS =
  EDITORS_BY_PLATFORM[process.platform as keyof typeof EDITORS_BY_PLATFORM] ||
  EDITORS_BY_PLATFORM.linux

// Config parsers - some are now async
const configParsers = {
  api_provider(provider?: string): Provider {
    if (!provider || provider === 'openai') return 'openai'
    if (provider === 'anthropic') return 'anthropic'
    throw new KnownError(
      "Invalid config property api_provider: Must be either 'openai' or 'anthropic'",
    )
  },
  OPENAI_KEY(key?: string) {
    // Skip validation if using Anthropic
    if (!key) {
      throw new KnownError(
        'Please set your OpenAI API key via `airelease config set OPENAI_KEY=<your token>`',
      )
    }
    parseAssert('OPENAI_KEY', key.startsWith('sk-'), 'Must start with "sk-"')
    // Key can range from 43~51 characters. There's no spec to assert this.

    return key
  },
  ANTHROPIC_API_KEY(key?: string) {
    if (!key) {
      throw new KnownError(
        'Please set your Anthropic API key via `airelease config set ANTHROPIC_API_KEY=<your token>`',
      )
    }
    // Validate Anthropic API key format
    parseAssert('ANTHROPIC_API_KEY', key.startsWith('sk-'), 'Must start with "sk-"')

    return key
  },
  locale(locale?: string) {
    if (!locale) {
      return 'en'
    }

    parseAssert('locale', locale, 'Cannot be empty')
    parseAssert(
      'locale',
      /^[a-z-]+$/i.test(locale),
      'Must be a valid locale (letters and dashes/underscores). You can consult the list of codes in: https://wikipedia.org/wiki/List_of_ISO_639-1_codes',
    )
    return locale
  },
  model(model?: string) {
    const id = model?.trim()
    if (!id)
      throw new KnownError(
        'Model ID cannot be empty. Run `airelease config models` to list models.',
      )
    return id
  },
  timeout(timeout?: string) {
    if (!timeout) {
      return 60_000
    }

    parseAssert('timeout', /^\d+$/.test(timeout), 'Must be an integer')

    const parsed = Number(timeout)
    parseAssert('timeout', parsed >= 500, 'Must be greater than 500ms')

    return parsed
  },
  async editor(editor?: string) {
    if (!editor) {
      return process.platform === 'win32' ? 'notepad' : 'vi'
    }

    parseAssert('editor', editor.trim().length > 0, 'Cannot be empty')

    // Get the appropriate editor list for the current platform
    const platformEditors =
      EDITORS_BY_PLATFORM[process.platform as keyof typeof EDITORS_BY_PLATFORM] ||
      EDITORS_BY_PLATFORM.linux

    // Check if the specified editor is in the common list for this platform
    const isCommonEditor = platformEditors.includes(editor)

    // Check if the editor is installed
    const isInstalled = await isCommandAvailable(editor)

    if (!isInstalled) {
      console.warn(`Warning: '${editor}' does not appear to be installed or is not in your PATH.`)

      // Suggest alternatives that are installed
      const installedEditors = await Promise.all(
        platformEditors.map(async (ed) => {
          const available = await isCommandAvailable(ed)
          return { name: ed, available }
        }),
      )

      const availableEditors = installedEditors.filter((ed) => ed.available).map((ed) => ed.name)

      if (availableEditors.length > 0) {
        console.warn(`Available editors on your system: ${availableEditors.join(', ')}`)
        console.warn(
          `Tip: Run 'airelease config set editor=${availableEditors[0]}' to use an available editor.`,
        )
      } else {
        console.warn('No common editors were detected on your system.')
      }
    } else if (!isCommonEditor) {
      console.warn(
        `Note: '${editor}' is not in the list of common editors for your platform, but it is installed.`,
      )
    }

    return editor
  },
} as const

// Export the lists of editors for UI selection
export const AVAILABLE_EDITORS = COMMON_EDITORS

// Define key literals first to avoid circular reference
type ConfigKey =
  | 'api_provider'
  | 'OPENAI_KEY'
  | 'ANTHROPIC_API_KEY'
  | 'locale'
  | 'model'
  | 'timeout'
  | 'editor'

type RawConfig = {
  [key in ConfigKey | ReturnType<typeof modelKey>]?: string
}

export type ValidConfig = {
  [Key in ConfigKey]: Awaited<ReturnType<(typeof configParsers)[Key]>>
}

const configPath = path.join(os.homedir(), '.airelease')

const readConfigFile = async (): Promise<RawConfig> => {
  const configExists = await fileExists(configPath)
  if (!configExists) {
    return Object.create(null)
  }

  const configString = await fs.readFile(configPath, 'utf8')
  return ini.parse(configString)
}

export const getProviderEnv = (): RawConfig => ({
  OPENAI_KEY: process.env.OPENAI_KEY || process.env.OPENAI_API_KEY,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_KEY,
})

export const providerLabels = { openai: 'OpenAI', anthropic: 'Claude (Anthropic)' }

const providerKey = (provider: Provider) =>
  provider === 'openai' ? 'OPENAI_KEY' : 'ANTHROPIC_API_KEY'

function storedModel(config: RawConfig, provider: Provider) {
  const storedProvider = configParsers.api_provider(config.api_provider)
  const value =
    config[modelKey(provider)] ?? (provider === storedProvider ? config.model : undefined)
  return value?.trim() || undefined
}

export async function getProviderSettings(override?: Provider) {
  const config = await readConfigFile()
  const provider = configParsers.api_provider(override ?? config.api_provider)
  const keyName = providerKey(provider)
  const envKey = getProviderEnv()[keyName]
  const rawKey = envKey ?? config[keyName]
  const model = storedModel(config, provider)
  let apiKey: string | undefined
  let timeout = configParsers.timeout()

  if (rawKey) {
    try {
      apiKey = configParsers[keyName](rawKey)
    } catch {
      // An invalid key is treated as missing until setup repairs it.
    }
  }
  try {
    timeout = configParsers.timeout(config.timeout)
  } catch {
    // Keep the default timeout while repairing setup.
  }

  return {
    provider,
    keyName,
    apiKey,
    hasEnvKey: Boolean(envKey),
    model: model ?? defaultModels[provider],
    hasSavedModel: model !== undefined,
    timeout,
  }
}

export const getConfig = async (
  cliConfig?: RawConfig,
  suppressErrors?: boolean,
): Promise<ValidConfig> => {
  const config = await readConfigFile()
  const provider = configParsers.api_provider(cliConfig?.api_provider ?? config.api_provider)
  const model = cliConfig?.model ?? storedModel(config, provider)
  const parsedConfig: Record<string, unknown> = {
    api_provider: provider,
    model: model?.trim() || defaultModels[provider],
  }
  const activeKey = providerKey(provider)
  for (const key of Object.keys(configParsers) as ConfigKey[]) {
    if (key === 'api_provider' || key === 'model') continue
    const isProviderKey = key === 'OPENAI_KEY' || key === 'ANTHROPIC_API_KEY'
    if (isProviderKey && key !== activeKey && !suppressErrors) continue
    const value = cliConfig?.[key] ?? config[key]
    try {
      parsedConfig[key] = await configParsers[key](value)
    } catch (error) {
      if (!suppressErrors) throw error
    }
  }
  return parsedConfig as ValidConfig
}

export const setConfigs = async (
  keyValues: [key: string, value: string][],
  modelProvider?: Provider,
) => {
  const config = await readConfigFile()
  // Attribute the legacy setting to its original provider before switching providers.
  const oldProvider = configParsers.api_provider(config.api_provider)
  const oldKey = modelKey(oldProvider)
  if (config.model) {
    config[oldKey] ??= config.model
    delete config.model
  }
  const nextProvider = keyValues.filter(([key]) => key === 'api_provider').pop()?.[1]
  const selected = modelProvider ?? configParsers.api_provider(nextProvider ?? oldProvider)

  for (const [key, value] of keyValues) {
    if (key === 'model') {
      config[modelKey(selected)] = configParsers.model(value)
      continue
    }
    if (!hasOwn(configParsers, key)) {
      const availableKeys = Object.keys(configParsers).join(', ')
      throw new KnownError(
        `Invalid config property: ${key}. Available properties are: ${availableKeys}`,
      )
    }

    try {
      // Handle both sync and async parsers
      const parsed = await Promise.resolve(configParsers[key as ConfigKey](value))
      config[key as ConfigKey] = parsed as any
    } catch (error) {
      if (error instanceof KnownError) {
        // Add more detailed information based on the key
        if (key === 'editor') {
          const platformEditors =
            EDITORS_BY_PLATFORM[process.platform as keyof typeof EDITORS_BY_PLATFORM] ||
            EDITORS_BY_PLATFORM.linux
          throw new KnownError(
            `${error.message}\nRecommended editors for your platform: ${platformEditors.join(
              ', ',
            )}`,
          )
        } else if (key === 'locale') {
          throw new KnownError(
            `${error.message}\nExample valid locales: en, en-US, fr, de-DE, ja, zh-CN`,
          )
        } else if (key === 'timeout') {
          throw new KnownError(
            `${error.message}\nTimeout should be specified in milliseconds (e.g., 10000 for 10 seconds)`,
          )
        } else {
          throw error // Re-throw the original error for other keys
        }
      } else {
        throw error // Re-throw non-KnownError exceptions
      }
    }
  }

  await fs.writeFile(configPath, ini.stringify(config), { encoding: 'utf8', mode: 0o600 })
}
