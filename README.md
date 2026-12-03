# airelease - AI-Powered Release Message Generator

Inspired by [aicommits](https://github.com/Nutlope/aicommits), `airelease` helps automate the generation of release messages from local Git history between release versions.

## Quick start

```bash
npm install -g airelease@latest
air config setup
```

To update the CLI later, run `npm update -g airelease`.

### Optional settings

| Setting | Purpose | Default | Command |
| --- | --- | --- | --- |
| `locale` | Release note language | `en` | `air config set locale=<locale>` |
| `editor` | Release note editor | `vi` or `notepad` | `air config set editor=<editor>` |
| `timeout` | API timeout (ms) | `60000` | `air config set timeout=<ms>` |

## Usage

```bash
airelease <major|minor|patch> -t <target-tag> -a <api-provider>
```

### Description

- **Target Version**: Specify the release version type (major, minor, or patch) to generate the release message.

- **Target Tag (-t)**: Specify the previous tag version to generate the release message. If omitted, the tool uses the latest previous tag.

- **API Provider (-a)**: Specify the API provider to use ("openai" or "anthropic"). If omitted, the configured default is used.

### Interactive Options

After generating a release message, you'll have three options:

1. **Just commit** - Proceed with the AI-generated message
2. **Edit message** - Open the message in your configured editor
3. **Cancel release** - Abort the release process

## How It Works

The tool reads local commit titles and bodies from the previous release tag to `HEAD` and adds a summary of the files that changed. It sends that context to your chosen AI provider, which groups related changes and explains their impact. It does not fetch pull requests or send the full code diff.

When editing messages, the tool opens your configured text editor (or system default) with full multiline support, allowing you to format your release notes with proper spacing and structure.

## Contributing

If you'd like to contribute to `airelease`, here's how to set up your development environment:

1. Clone the repository:

   ```bash
   git clone https://github.com/Coldsewoo/airelease.git
   cd airelease
   ```

2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Make your changes and test locally:
   ```bash
   npm run build
   ./dist/cli.mjs <command>
   ```

## Maintainers

- [Coldsewoo](https://github.com/Coldsewoo)
