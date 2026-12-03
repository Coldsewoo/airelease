# airelease - AI-Powered Release Message Generator

Inspired by [aicommits](https://github.com/Nutlope/aicommits), `airelease` helps automate the generation of release messages from local Git history between release versions.

## Quick start

```bash
npm install -g airelease@latest
air config setup
```

Choose a provider, then select a model. If an API key is already saved, press **Enter** on the empty key prompt to keep it, or paste a new key to replace it. If no key is set, setup shows where to get one. Keys already set in your shell are used as-is.

Use the arrow keys to move and **Enter** to select. Press **`Esc`** to cancel at any step, or **`q`** in a selection menu. A new key is masked while you type and saved to your local `~/.airelease` file only after you choose a model.

Run `air config` to check your settings without displaying the key. When ready, run `air patch` in the repository you want to release and review the notes before confirming a local version commit and tag.

To update the CLI later, run `npm update -g airelease`.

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

## Advanced configuration

<details>
<summary>Manual commands and configuration reference</summary>

The existing commands are still available if you prefer manual configuration.

```bash
air config models             # List models for the active provider
air config model              # Choose a model without rerunning setup
air config model anthropic    # Choose a Claude model without switching providers
air config get model          # Show the active provider's saved model
```

The model picker shows standard models and keeps up to eight rows visible, with fewer in shorter terminals. Dated snapshots, previews, and fine-tuned models are hidden. To use an exact model ID that is not listed, activate its provider and set the ID explicitly with `air config set model=<id>`.

Set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` in your shell if you prefer not to store a key locally. Shell keys take precedence and are not copied to the local configuration file.

| Option              | Description                     | Default           | Command                                        |
| ------------------- | ------------------------------- | ----------------- | ---------------------------------------------- |
| `api_provider`      | AI provider to use              | openai            | `airelease config set api_provider=<provider>` |
| `OPENAI_KEY`        | Your OpenAI API key             |                   | `airelease config set OPENAI_KEY=<key>`        |
| `ANTHROPIC_API_KEY` | Your Anthropic API key          |                   | `airelease config set ANTHROPIC_API_KEY=<key>` |
| `model`             | AI model to use                 | Provider-specific | `airelease config set model=<model>`           |
| `locale`            | Language for generated messages | en                | `airelease config set locale=<locale>`         |
| `editor`            | Text editor for message editing | Platform default  | `airelease config set editor=<editor>`         |
| `timeout`           | API timeout in milliseconds     | 60000             | `airelease config set timeout=<ms>`            |

### Models

#### OpenAI Models

- https://platform.openai.com/docs/models

#### Anthropic Models

- https://docs.anthropic.com/en/docs/about-claude/models/overview

</details>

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

## Publishing

Pushing a stable `vX.Y.Z` tag that matches `package.json` runs the tests, builds the package, and publishes it to npm. Push `main` with the release commit before pushing its tag.

One-time setup for a maintainer: in the npm package's Trusted Publisher settings, select GitHub Actions and set the owner to `Coldsewoo`, repository to `airelease`, and workflow filename to `publish.yml`. Leave the environment field blank and enable direct `npm publish`.

The workflow uses OIDC, so it does not need an `.env` file or an npm token in GitHub Secrets.

## Maintainers

- [Coldsewoo](https://github.com/Coldsewoo)
