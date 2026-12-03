# airelease - AI-Powered Release Message Generator

Inspired by [aicommits](https://github.com/Nutlope/aicommits), `airelease` helps automate the generation of release messages from local Git history between release versions.

## How to Use

### 1. Installation

To install `airelease`, run:

```bash
npm i -g airelease@latest
```

### 2. Retrieve API Key

Get your API key from one of the following providers:

- [OpenAI](https://platform.openai.com/account/api-keys)
- [Anthropic](https://console.anthropic.com/settings/keys)

### 3. Set API Key

Configure the API key for your chosen provider by running:

```bash
# For OpenAI
airelease config set OPENAI_KEY=<your-openai-api-key>

# For Anthropic
airelease config set ANTHROPIC_API_KEY=<your-anthropic-api-key>
airelease config set api_provider=anthropic
```

This will create a `.airelease` file in your home directory.

Note: By default, OpenAI is used as the API provider. You can switch between providers using the `api_provider` setting.

### 4. Configure Editor (Optional)

Set your preferred editor for editing release messages:

```bash

# Direct selection
airelease config set editor=vim

```

The tool will automatically detect installed editors on your system and provide recommendations.

### 5. Upgrading

To check the installed version:

```bash
airelease --version
```

If it's not the latest version, update with:

```bash
npm update -g airelease
```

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

## Choose a model

```bash
airelease config models             # List candidates for the current provider
airelease config model              # Choose and save a model interactively
airelease config model anthropic    # Pick for Claude without changing providers
```

Models are listed using your provider API key. OpenAI's list does not report endpoint capabilities, so the CLI filters out known non-text models. You can still use `airelease config set model=<id>` to save an ID directly. Model selections are saved separately for OpenAI and Anthropic.

## How It Works

The tool reads local commit titles and bodies from the previous release tag to `HEAD` and adds a summary of the files that changed. It sends that context to your chosen AI provider, which groups related changes and explains their impact. It does not fetch pull requests or send the full code diff.

When editing messages, the tool opens your configured text editor (or system default) with full multiline support, allowing you to format your release notes with proper spacing and structure.

## Configurable Options

| Option              | Description                     | Default           | Command                                        |
| ------------------- | ------------------------------- | ----------------- | ---------------------------------------------- |
| `api_provider`      | AI provider to use              | openai            | `airelease config set api_provider=<provider>` |
| `OPENAI_KEY`        | Your OpenAI API key             |                   | `airelease config set OPENAI_KEY=<key>`        |
| `ANTHROPIC_API_KEY` | Your Anthropic API key          |                   | `airelease config set ANTHROPIC_API_KEY=<key>` |
| `model`             | AI model to use                 | Provider-specific | `airelease config set model=<model>`           |
| `locale`            | Language for generated messages | en                | `airelease config set locale=<locale>`         |
| `editor`            | Text editor for message editing | Platform default  | `airelease config set editor=<editor>`         |
| `timeout`           | API timeout in milliseconds     | 10000             | `airelease config set timeout=<ms>`            |

### Models

#### OpenAI Models

- https://platform.openai.com/docs/models

#### Anthropic Models

- https://docs.anthropic.com/en/docs/about-claude/models/overview

### Contributing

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
