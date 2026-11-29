# FLRRC Engine

FLRRC Engine is an independent VS Code extension with a dedicated Activity Bar container and chat sidebar. It does not replace or modify VS Code's GitHub Copilot Chat.

## Model integration and privacy

The extension sends each explicitly submitted question from the Webview to the VS Code extension host. The host uses `@gradio/client` to call the public [FLRRC Decision Engine Space](https://huggingface.co/spaces/bhargavsai2005/flrrc-decision-engine), using its `/decide` endpoint. Only that question is sent for inference; the extension does not send workspace files, editor contents, selections, chat history, profile data, credentials, or tokens.

An internet connection and availability of the public Hugging Face Space are required. The Space may be sleeping or starting, so responses can take longer than usual. The extension does not automatically retry failed requests.

**New Chat** clears the visible conversation and invalidates the pending response so it cannot reappear. It does not cancel inference already running at the Space. If the initial Space connection is still pending, the question may still be submitted after that connection completes. This integration does not impose a request timeout; if a request stalls, New Chat remains available and any late response is ignored.

Questions are limited to 10,000 characters. The extension host enforces this limit before making a model request.

## Development

Requirements: Node.js and npm.

```sh
npm install
npm test
```

Tests use mocked model clients and do not call the live Space.

To launch the Extension Development Host:

1. Open this repository folder in VS Code.
2. Press **F5** (or choose **Run > Start Debugging**) and select **Run FLRRC Engine Extension** if prompted.
3. In the Extension Development Host window, select the **FLRRC Engine** icon in the Activity Bar.
4. Open the sidebar, read the privacy notice, and submit a question. Wait for the model response or an error; choose **New Chat** to clear the conversation.

## Packaging

Run `npm run package` to create a VS Code extension package (`.vsix`).
