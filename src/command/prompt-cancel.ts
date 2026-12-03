import type { Key } from 'node:readline'

export function withPromptCancel<T>(prompt: Promise<T>, allowQ = true) {
  const onKeypress = (_input: string | undefined, key?: Key) => {
    if (key?.name === 'escape' || (allowQ && key?.name === 'q' && !key.ctrl && !key.meta)) {
      // Reuse Clack's Ctrl+C handler so it restores the cursor and terminal mode.
      process.stdin.emit('keypress', '\x03', { name: 'c', ctrl: true, sequence: '\x03' })
    }
  }

  process.stdin.on('keypress', onKeypress)
  return prompt.finally(() => process.stdin.off('keypress', onKeypress))
}
