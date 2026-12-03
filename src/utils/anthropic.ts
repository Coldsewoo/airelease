import { KnownError } from './error.js'
import { generatePrompt } from './prompt.js'
import { cleanReleaseNotes, requestProvider } from './provider-http.js'
import type { ModelOption } from './provider-http.js'

type ClaudeModelsPage = {
  data: { id: string; display_name: string }[]
  has_more: boolean
  last_id: string | null
}

type ClaudeMessage = {
  stop_reason: string | null
  content: { type: string; text?: string }[]
}

const requestClaude = <T>(apiKey: string, path: string, timeout: number, body?: object) =>
  requestProvider<T>({
    provider: 'Anthropic',
    host: 'api.anthropic.com',
    path,
    headers: { 'anthropic-version': '2026-10-21', 'x-api-key': apiKey },
    timeout,
    body,
  })

export async function listModels(apiKey: string, timeout: number): Promise<ModelOption[]> {
  const models: ModelOption[] = []
  const seen = new Set<string>()
  const query = new URLSearchParams({ lifecycle: 'active' })
  while (true) {
    const page = await requestClaude<ClaudeModelsPage>(apiKey, `/v1/models?${query}`, timeout)
    models.push(...page.data.map(({ id, display_name }) => ({ id, label: display_name })))
    if (!page.has_more) return models
    if (!page.last_id || seen.has(page.last_id)) {
      throw new KnownError('Anthropic returned an invalid models page cursor.')
    }
    seen.add(page.last_id)
    query.set('after_id', page.last_id)
  }
}

export async function generateCommitMessage(
  apiKey: string,
  model: string,
  locale: string,
  releaseContext: string,
  timeout: number,
) {
  const response = await requestClaude<ClaudeMessage>(apiKey, '/v1/messages', timeout, {
    model,
    system: generatePrompt(locale),
    messages: [{ role: 'user', content: releaseContext }],
    max_tokens: 8192,
  })
  if (response.stop_reason === 'max_tokens' || response.stop_reason === 'refusal') {
    throw new KnownError(`Anthropic did not complete the release notes: ${response.stop_reason}.`)
  }
  const text = cleanReleaseNotes(
    response.content
      .filter(({ type }) => type === 'text')
      .map(({ text }) => text)
      .join('\n'),
  )
  return text ? [text] : []
}
