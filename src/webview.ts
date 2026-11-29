import { MAX_QUESTION_LENGTH } from "./constants";

export function getWebviewHtml(nonce: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src 'none'; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none';">
  <title>FLRRC Engine</title>
  <style nonce="${nonce}">
    :root {
      color-scheme: dark;
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
    }

    * { box-sizing: border-box; }

    body {
      height: 100vh;
      min-height: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--vscode-sideBar-background);
    }

    button, textarea { font: inherit; }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }

    .brand {
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 9px;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.02em;
    }

    .brand-mark {
      display: grid;
      width: 25px;
      height: 25px;
      place-items: center;
      border-radius: 6px;
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
      font-size: 14px;
      font-weight: 700;
    }

    button {
      border: 0;
      border-radius: 5px;
      cursor: pointer;
    }

    button:focus-visible, textarea:focus-visible {
      outline: 1px solid var(--vscode-focusBorder);
      outline-offset: 2px;
    }

    .new-chat {
      flex: 0 0 auto;
      padding: 6px 8px;
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
    }

    .new-chat:hover, .send:hover:not(:disabled) {
      background: var(--vscode-button-hoverBackground);
    }

    .messages {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow-y: auto;
      padding: 14px 12px;
    }

    .empty-state {
      margin: auto 0;
      color: var(--vscode-descriptionForeground);
      text-align: center;
      line-height: 1.5;
    }

    .privacy-notice {
      margin: 0;
      padding: 8px 12px;
      color: var(--vscode-descriptionForeground);
      border-bottom: 1px solid var(--vscode-panel-border);
      font-size: 11px;
      line-height: 1.4;
    }

    .message {
      max-width: 100%;
      padding: 10px 11px;
      border-radius: 8px;
      overflow-wrap: anywhere;
      line-height: 1.45;
    }

    .message.user {
      align-self: flex-end;
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, transparent);
    }

    .message.assistant {
      align-self: stretch;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
    }

    .message.error {
      align-self: stretch;
      border: 1px solid var(--vscode-inputValidation-errorBorder);
      background: var(--vscode-inputValidation-errorBackground);
    }

    .message-label {
      display: block;
      margin-bottom: 4px;
      color: var(--vscode-descriptionForeground);
      font-size: 11px;
      font-weight: 600;
    }

    .message p { margin: 0; white-space: pre-wrap; }

    .loading {
      padding: 0 12px 10px;
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }

    .loading[hidden] { display: none; }

    .composer {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      padding: 10px 12px 12px;
      border-top: 1px solid var(--vscode-panel-border);
    }

    textarea {
      flex: 1;
      min-width: 0;
      min-height: 38px;
      max-height: 120px;
      resize: vertical;
      padding: 9px 10px;
      color: var(--vscode-input-foreground);
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, transparent);
      border-radius: 6px;
    }

    textarea::placeholder { color: var(--vscode-input-placeholderForeground); }

    .send {
      min-height: 38px;
      padding: 0 11px;
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
    }

    .send:disabled {
      cursor: default;
      opacity: 0.6;
    }
  </style>
</head>
<body>
  <header class="header">
    <div class="brand"><span class="brand-mark" aria-hidden="true">F</span><span>FLRRC Engine</span></div>
    <button class="new-chat" id="new-chat" type="button" aria-label="Start a new chat">New Chat</button>
  </header>
  <p class="privacy-notice">Submitted questions are sent to the public Hugging Face FLRRC Space for inference. Do not include sensitive information.</p>
  <main class="messages" id="messages" aria-live="polite">
    <p class="empty-state" id="empty-state">Ask a question to get a response from FLRRC Engine.</p>
  </main>
  <div class="loading" id="loading" role="status" aria-live="polite" hidden>Waiting for the FLRRC model...</div>
  <form class="composer" id="composer">
    <textarea id="message-input" rows="1" maxlength="${MAX_QUESTION_LENGTH}" aria-label="Message" placeholder="Ask FLRRC Engine…" required></textarea>
    <button class="send" id="send-button" type="submit">Send</button>
  </form>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const form = document.querySelector("#composer");
    const input = document.querySelector("#message-input");
    const messages = document.querySelector("#messages");
    const emptyState = document.querySelector("#empty-state");
    const loading = document.querySelector("#loading");
    const sendButton = document.querySelector("#send-button");
    const newChatButton = document.querySelector("#new-chat");
    let pendingRequestId;

    function addMessage(role, text, labelText) {
      emptyState.remove();
      const message = document.createElement("article");
      message.className = "message " + role;
      const label = document.createElement("span");
      label.className = "message-label";
      label.textContent = labelText || (role === "user" ? "You" : "FLRRC Engine");
      const content = document.createElement("p");
      content.textContent = text;
      message.append(label, content);
      messages.append(message);
      messages.scrollTop = messages.scrollHeight;
    }

    function setLoading(isLoading) {
      loading.hidden = !isLoading;
      sendButton.disabled = isLoading;
      input.disabled = isLoading;
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text || pendingRequestId !== undefined) return;
      const requestId = crypto.randomUUID();
      pendingRequestId = requestId;
      addMessage("user", text);
      input.value = "";
      setLoading(true);
      vscode.postMessage({ type: "submit", requestId, question: text });
    });

    window.addEventListener("message", (event) => {
      const message = event.data;
      if (!message || message.requestId !== pendingRequestId) return;

      if (message.type === "response" && typeof message.response === "string") {
        pendingRequestId = undefined;
        setLoading(false);
        addMessage("assistant", message.response);
        input.focus();
      } else if (message.type === "error" && typeof message.message === "string") {
        pendingRequestId = undefined;
        setLoading(false);
        addMessage("error", message.message, "Request failed");
        input.focus();
      }
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    newChatButton.addEventListener("click", () => {
      if (pendingRequestId !== undefined) {
        vscode.postMessage({ type: "cancel", requestId: pendingRequestId });
        pendingRequestId = undefined;
      }
      setLoading(false);
      messages.replaceChildren(emptyState);
      input.value = "";
      input.focus();
    });
  </script>
</body>
</html>`;
}
