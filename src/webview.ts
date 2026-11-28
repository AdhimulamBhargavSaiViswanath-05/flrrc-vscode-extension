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
  <main class="messages" id="messages" aria-live="polite">
    <p class="empty-state" id="empty-state">Start a conversation. Model integration is not connected yet.</p>
  </main>
  <div class="loading" id="loading" role="status" aria-live="polite" hidden>Preparing temporary response...</div>
  <form class="composer" id="composer">
    <textarea id="message-input" rows="1" aria-label="Message" placeholder="Ask FLRRC Engine…" required></textarea>
    <button class="send" id="send-button" type="submit">Send</button>
  </form>
  <script nonce="${nonce}">
    const form = document.querySelector("#composer");
    const input = document.querySelector("#message-input");
    const messages = document.querySelector("#messages");
    const emptyState = document.querySelector("#empty-state");
    const loading = document.querySelector("#loading");
    const sendButton = document.querySelector("#send-button");
    const newChatButton = document.querySelector("#new-chat");
    let responseTimer;

    function addMessage(role, text) {
      emptyState.remove();
      const message = document.createElement("article");
      message.className = "message " + role;
      const label = document.createElement("span");
      label.className = "message-label";
      label.textContent = role === "user" ? "You" : "FLRRC Engine";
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
      if (!text || responseTimer !== undefined) return;
      addMessage("user", text);
      input.value = "";
      setLoading(true);
      responseTimer = window.setTimeout(() => {
        responseTimer = undefined;
        setLoading(false);
        addMessage("assistant", "Temporary placeholder response - model integration is pending.");
        input.focus();
      }, 650);
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    newChatButton.addEventListener("click", () => {
      if (responseTimer !== undefined) {
        window.clearTimeout(responseTimer);
        responseTimer = undefined;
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
