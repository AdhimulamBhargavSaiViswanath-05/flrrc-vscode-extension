# FLRRC Engine

**FLRRC Engine 0.1.0** is an AI-powered decision-support assistant for Visual Studio Code, powered by the FLRRC Decision Engine. FLRRC stands for **Facts, Logic, Reasoning, Representation, and Conclusion**.

The extension provides its own Activity Bar icon and chat sidebar. It sends a submitted question to the author's public Hugging Face [FLRRC Decision Engine Space](https://huggingface.co/spaces/bhargavsai2005/flrrc-decision-engine) for inference.

## Features available in 0.1.0

- Dedicated FLRRC Engine Activity Bar container and sidebar chat.
- Cloud inference through the Hugging Face Space `/decide` endpoint.
- Extension-host validation of non-empty questions up to 10,000 characters.
- Loading state, model response, and user-readable error feedback.
- New Chat, request ID tracking, bounded replay tracking, and stale-response suppression.
- Safe plain-text rendering of model responses.
- First-use introduction with a command to reopen it.
- Restrictive Webview Content Security Policy.

## Installation

Obtain `flrrc-engine-0.1.0.vsix` from the project's distribution source.

### Install through the VS Code UI

1. Open **Extensions** in VS Code.
2. Select the **three-dot menu** in the Extensions view.
3. Choose **Install from VSIX...**.
4. Select `flrrc-engine-0.1.0.vsix`.
5. Select the FLRRC Engine icon in the Activity Bar.

### Install from a terminal

On Windows, replace `YourName` with your Windows account name and use the absolute path where you saved the VSIX:

```powershell
code --install-extension "C:\Users\YourName\Downloads\flrrc-engine-0.1.0.vsix"
```

The `code` command must be available in your terminal. Restart or reload VS Code if the extension does not appear immediately.

Ordinary installed use does **not** require Node.js or Python. These tools are only needed for development and building the extension from source.

## Open and use FLRRC Engine

1. Select the **FLRRC Engine** icon in the Activity Bar.
2. Read the welcome introduction. It appears on first use; **Start a chat** closes it.
3. Enter a decision-making question and select **Send** (or press Enter).
4. Use **New Chat** to clear the visible conversation.
5. To reopen the introduction, run **FLRRC Engine: Show Introduction** from the Command Palette (`Ctrl+Shift+P`).

## System requirements

- Visual Studio Code satisfying the manifest engine requirement, `^1.85.0`.
- Internet access to reach the public Hugging Face Space.

The Space may be sleeping or starting, so responses can take longer than usual. The current extension does not impose a request timeout or retry failed requests. The extension is packaged with its required runtime dependencies. Cross-operating-system installation and behavior have not been independently verified; this README does not claim cross-platform compatibility.

## Architecture

```text
FLRRC Engine Webview
        │ submitted question only
        ▼
VS Code extension host
        │ @gradio/client 2.8.0, /decide
        ▼
Public Hugging Face FLRRC Decision Engine Space
```

Model requests run in the VS Code extension host, not in the Webview. New Chat invalidates a pending response so it cannot reappear, but does not cancel inference already running. If the initial Space connection is still pending, the question may still be submitted after that connection completes.

## Privacy and data flow

Each submitted question is sent to the public Hugging Face Space for inference. Do not submit passwords, secrets, private keys, or confidential information. The extension does not send workspace files, editor contents, selected code, chat history, profile information, credentials, or tokens. The model response is treated as untrusted text and rendered as text.

## Current limitations

- An internet connection and availability of the public Space are required.
- Cold starts and slow responses are possible; there is no request timeout or automatic retry.
- New Chat hides stale responses but cannot cancel a request already submitted or still connecting.
- Conversations are not persisted.
- The extension does not inspect workspaces or files and does not modify code.

## Roadmap — not currently implemented

Potential future capabilities include workspace/project awareness, file and code analysis, persistent memory or user profiles, agent-based code modifications, terminal command execution, and local model inference. None of these capabilities are part of version 0.1.0.

## Troubleshooting

- **No Activity Bar icon:** check the Activity Bar overflow menu and confirm FLRRC Engine is enabled in Extensions.
- **No model response:** check internet access and Space availability. A cold start may take time. Select **New Chat** to clear a request that appears stalled; this does not cancel server-side inference.
- **Reopen the introduction:** run **FLRRC Engine: Show Introduction** from the Command Palette.
- **Development diagnostics:** open **View → Output** and select **FLRRC Engine**.
- **Development or test failure:** from the repository folder, run `npm install` followed by `npm test`.

## Development

Requirements for building from source: Node.js and npm.

```sh
npm install
npm test
npm run package
```

Press **F5** in the repository opened in VS Code to launch the Extension Development Host. The automated tests use mocks and do not call the live Space.

## Project information

- **Product:** FLRRC Engine
- **Extension ID:** `flrrc.flrrc-engine`
- **Version:** `0.1.0`
- **Publisher:** `flrrc`
- **Author:** ADHIMULAM BHARGAV SAI VISWANATH
- **Repository:** [flrrc-vscode-extension](https://github.com/AdhimulamBhargavSaiViswanath-05/flrrc-vscode-extension)
- **License:** MIT
