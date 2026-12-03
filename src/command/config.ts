import { command } from 'cleye'
import { red } from 'kolorist'
import { manageModels } from './models.js'
import { runSetup, showConfigStatus } from './setup.js'
import { hasOwn, getConfig, setConfigs } from '../utils/config.js'
import { KnownError, handleCliError } from '../utils/error.js'

export default command(
  {
    name: 'config',
    parameters: ['[mode]', '[arguments...]'],
    help: {
      description: 'Check your configuration or run the setup wizard',
      examples: [
        'air config        # Show your setup status',
        'air config setup  # Set your provider, API key, and model',
      ],
    },
  },
  (argv) => {
    ;(async () => {
      const { mode, arguments: keyValues = [] } = argv._

      if (!mode) {
        await showConfigStatus()
        return
      }

      if (mode === 'setup') {
        if (keyValues.length) throw new KnownError('Usage: air config setup')
        await runSetup()
        return
      }

      if (mode === 'models' || mode === 'model') {
        if (keyValues.length > 1)
          throw new KnownError(`Usage: airelease config ${mode} [openai|anthropic]`)
        await manageModels(mode, keyValues[0])
        return
      }

      if (mode === 'get') {
        const config = await getConfig({}, true)

        // If no specific keys are provided, show all config values
        if (keyValues.length === 0) {
          console.log('Current configuration:')
          for (const [key, value] of Object.entries(config)) {
            const display = key === 'OPENAI_KEY' || key === 'ANTHROPIC_API_KEY' ? '[set]' : value
            console.log(`  ${key}=${display}`)
          }
          console.log('\nAPI Provider Info:')
          console.log(`  Current API: ${config.api_provider || 'openai'}`)
          console.log(`  Available providers: openai, anthropic`)
          return
        }

        // Show specific requested keys
        for (const key of keyValues) {
          if (hasOwn(config, key)) {
            console.log(`${key}=${config[key as keyof typeof config]}`)
          }
        }
        return
      }

      if (mode === 'set') {
        await setConfigs(keyValues.map((keyValue) => keyValue.split('=') as [string, string]))
        return
      }

      throw new KnownError(
        `Unknown config command: ${mode}. Run \`air config setup\` to get started.`,
      )
    })().catch((error) => {
      console.error(`${red('✖')} ${error.message}`)
      handleCliError(error)
      process.exit(1)
    })
  },
)
