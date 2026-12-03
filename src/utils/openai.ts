import { KnownError } from './error.js'
import { generatePrompt } from './prompt.js'
import { cleanReleaseNotes, requestProvider } from './provider-http.js'
import type { ModelOption } from './provider-http.js'

type OpenAIResponse = {
  status: string
  error?: { message?: string } | null
  incomplete_details?: { reason?: string } | null
  output: { type: string; content?: { type: string; text?: string }[] }[]
}

const requestOpenAI = <T>(apiKey: string, path: string, timeout: number, body?: object) =>
  requestProvider<T>({
    provider: 'OpenAI',
    host: 'api.openai.com',
    path,
    headers: { Authorization: `Bearer ${apiKey}` },
    timeout,
    body,
  })

export async function listModels(apiKey: string, timeout: number): Promise<ModelOption[]> {
  const { data } = await requestOpenAI<{ data: { id: string; created: number }[] }>(
    apiKey,
    '/v1/models',
    timeout,
  )
  // The list endpoint doesn't report capabilities. Exclude known non-text model families.
  return data
    .filter(({ id }) => /^(?:gpt-|o\d(?:-|$)|ft:)/.test(id))
    .filter(
      ({ id }) =>
        !/(?:^|[-:])(?:audio|realtime|transcribe|tts|image|search|codex|instruct|chat)(?:[-:]|$)/.test(
          id,
        ),
    )
    .sort((a, b) => b.created - a.created || a.id.localeCompare(b.id))
    .map(({ id }) => ({ id, label: id }))
}

export async function generateCommitMessage(
  apiKey: string,
  model: string,
  locale: string,
  releaseContext: string,
  timeout: number,
) {
  const response = await requestOpenAI<OpenAIResponse>(apiKey, '/v1/responses', timeout, {
    model,
    instructions: generatePrompt(locale),
    input: releaseContext,
    max_output_tokens: 8192,
    store: false,
  })
  if (response.status !== 'completed') {
    const detail = response.error?.message ?? response.incomplete_details?.reason ?? response.status
    throw new KnownError(`OpenAI did not complete the release notes: ${detail}.`)
  }
  const text = cleanReleaseNotes(
    response.output
      .filter(({ type }) => type === 'message')
      .flatMap(({ content }) => content ?? [])
      .filter(({ type }) => type === 'output_text')
      .map(({ text }) => text)
      .join('\n'),
  )
  return text ? [text] : []
}
