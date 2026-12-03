import https from 'node:https'
import { KnownError } from './error.js'

export class ProviderApiError extends KnownError {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

type ProviderRequest = {
  provider: string
  host: string
  path: string
  headers: Record<string, string>
  timeout: number
  body?: object
}

export function requestProvider<T>({
  provider,
  host,
  path,
  headers,
  timeout,
  body,
}: ProviderRequest) {
  return new Promise<T>((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body)
    const request = https.request(
      {
        hostname: host,
        path,
        method: payload === undefined ? 'GET' : 'POST',
        headers:
          payload === undefined
            ? headers
            : {
                ...headers,
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              },
        timeout,
      },
      (response) => {
        let raw = ''
        response.setEncoding('utf8')
        response.on('data', (chunk: string) => (raw += chunk))
        response.on('error', reject)
        response.on('end', () => {
          let data: unknown
          try {
            data = JSON.parse(raw)
          } catch {
            // Some service errors are returned without a JSON body.
          }
          const status = response.statusCode ?? 0
          if (status < 200 || status >= 300) {
            const error = data as { error?: { message?: string } } | undefined
            const detail = error?.error?.message ?? response.statusMessage
            reject(
              new ProviderApiError(
                status,
                `${provider} API error (${status})${detail ? `: ${detail}` : ''}`,
              ),
            )
          } else if (data === undefined) {
            reject(new KnownError(`${provider} returned an invalid JSON response.`))
          } else {
            resolve(data as T)
          }
        })
      },
    )
    request.on('error', (error: NodeJS.ErrnoException) => {
      reject(
        error instanceof KnownError
          ? error
          : new KnownError(`${provider} request failed: ${error.code ?? error.message}`),
      )
    })
    request.on('timeout', () => {
      request.destroy(
        new KnownError(
          `${provider} request timed out after ${timeout} ms. Increase the config timeout.`,
        ),
      )
    })
    request.end(payload)
  })
}

export type ModelOption = { id: string; label: string }

export function cleanReleaseNotes(text: string) {
  return text
    .trim()
    .replace(/^\x60\x60\x60(?:markdown|md)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60\x60\x60$/i, '$1')
    .trim()
}
