# FLRRC Engine

FLRRC Engine is an independent VS Code extension foundation with a dedicated Activity Bar container and chat sidebar. It does not replace or modify VS Code's GitHub Copilot Chat.

## Development

Requirements: Node.js and npm.

```sh
npm install
npm test
```

To launch the Extension Development Host:

1. Open this repository folder in VS Code.
2. Press **F5** (or choose **Run > Start Debugging**) and select **Run FLRRC Engine Extension** if prompted.
3. In the Extension Development Host window, select the **FLRRC Engine** icon in the Activity Bar.
4. Confirm the FLRRC Engine sidebar opens. Send a message to see the temporary placeholder response, then choose **New Chat** to clear the conversation.

The chat currently runs entirely in the webview. Model integration is intentionally not connected.

## Packaging

Run `npm run package` to create a VS Code extension package (`.vsix`).
