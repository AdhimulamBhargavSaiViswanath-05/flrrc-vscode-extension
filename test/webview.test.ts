import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import { getWebviewHtml } from "../src/webview";

test("webview HTML applies its nonce to inline resources and blocks external sources", () => {
  const nonce = "test-nonce";
  const html = getWebviewHtml(nonce, "0.1.0");

  assert.match(html, /default-src 'none'/);
  assert.match(html, /style-src 'nonce-test-nonce'/);
  assert.match(html, /script-src 'nonce-test-nonce'/);
  assert.match(html, /<style nonce="test-nonce">/);
  assert.match(html, /<script nonce="test-nonce">/);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /https?:\/\//);
});

test("webview keeps the chat controls and visible privacy notice", () => {
  const html = getWebviewHtml("test-nonce", "0.1.0");

  assert.match(html, /id="new-chat"/);
  assert.match(html, /id="messages"/);
  assert.match(html, /id="message-input"/);
  assert.match(html, /maxlength="10000"/);
  assert.match(html, /id="send-button"/);
  assert.match(html, /Submitted questions are sent to the public Hugging Face FLRRC Space/);
  assert.doesNotMatch(html, /Temporary placeholder response/);
});

class FakeElement {
  readonly children: FakeElement[] = [];
  readonly listeners = new Map<string, (event: any) => void>();
  className = "";
  textContent = "";
  value = "";
  disabled = false;
  hidden = false;
  scrollTop = 0;
  parent: FakeElement | undefined;

  constructor(readonly tagName = "div") {}

  addEventListener(name: string, listener: (event: any) => void): void {
    this.listeners.set(name, listener);
  }

  dispatch(name: string, event: any = {}): void {
    this.listeners.get(name)?.(event);
  }

  append(...elements: FakeElement[]): void {
    for (const element of elements) {
      element.parent = this;
      this.children.push(element);
    }
  }

  remove(): void {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = undefined;
  }

  replaceChildren(...elements: FakeElement[]): void {
    for (const child of this.children) child.parent = undefined;
    this.children.length = 0;
    this.append(...elements);
  }

  focus(): void {}

  requestSubmit(): void {
    this.dispatch("submit", { preventDefault() {} });
  }

  get scrollHeight(): number {
    return this.children.length;
  }
}

function startWebviewScript(savedState?: unknown) {
  const html = getWebviewHtml("test-nonce", "0.1.0");
  const script = html.match(/<script nonce="test-nonce">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);

  const messages = new FakeElement("main");
  const emptyState = new FakeElement("p");
  emptyState.textContent = "Empty state";
  messages.append(emptyState);
  const introduction = new FakeElement("section");
  introduction.hidden = true;

  const elements = new Map<string, FakeElement>([
    ["#composer", new FakeElement("form")],
    ["#message-input", new FakeElement("textarea")],
    ["#messages", messages],
    ["#empty-state", emptyState],
    ["#introduction", introduction],
    ["#start-chat", new FakeElement("button")],
    ["#loading", new FakeElement("div")],
    ["#send-button", new FakeElement("button")],
    ["#new-chat", new FakeElement("button")]
  ]);
  const windowListeners = new Map<string, (event: any) => void>();
  const postedMessages: unknown[] = [];
  let state = savedState;
  const context = {
    acquireVsCodeApi: () => ({
      postMessage: (message: unknown) => {
        postedMessages.push(message);
      },
      getState: () => state,
      setState: (nextState: unknown) => {
        state = nextState;
      }
    }),
    crypto: {
      randomUUID: () => "b94d27b9-934d-3e08-a52e-52d7da7dabfa"
    },
    document: {
      querySelector: (selector: string) => {
        const element = elements.get(selector);
        assert.ok(element, `Unexpected selector: ${selector}`);
        return element;
      },
      createElement: (tagName: string) => new FakeElement(tagName)
    },
    window: {
      addEventListener: (name: string, listener: (event: any) => void) =>
        windowListeners.set(name, listener)
    }
  };

  runInNewContext(script, context);
  const initializationMessages = [...postedMessages];
  postedMessages.length = 0;

  return {
    elements,
    postedMessages,
    initializationMessages,
    getState: () => state,
    sendForm() {
      elements.get("#composer")?.requestSubmit();
    },
    clickNewChat() {
      elements.get("#new-chat")?.dispatch("click");
    },
    receive(message: unknown) {
      windowListeners.get("message")?.({ data: message });
    }
  };
}

test("introduction is shown once, remembers that it was seen, and can be reopened", () => {
  const firstView = startWebviewScript();
  const introduction = firstView.elements.get("#introduction");
  const startChat = firstView.elements.get("#start-chat");
  assert.ok(introduction && startChat);

  assert.equal(introduction.hidden, false);
  assert.deepEqual(
    JSON.parse(JSON.stringify(firstView.getState())),
    { hasSeenIntroduction: true }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(firstView.initializationMessages)),
    [{ type: "ready" }]
  );

  const reopenedView = startWebviewScript(firstView.getState());
  const reopenedIntroduction = reopenedView.elements.get("#introduction");
  const reopenedStartChat = reopenedView.elements.get("#start-chat");
  assert.ok(reopenedIntroduction && reopenedStartChat);
  assert.equal(reopenedIntroduction.hidden, true);

  reopenedView.receive({ type: "showIntroduction" });
  assert.equal(reopenedIntroduction.hidden, false);
  reopenedStartChat.dispatch("click");
  assert.equal(reopenedIntroduction.hidden, true);
});

test("webview sends the submitted question and clears loading on success", () => {
  const webview = startWebviewScript();
  const input = webview.elements.get("#message-input");
  const loading = webview.elements.get("#loading");
  const sendButton = webview.elements.get("#send-button");
  const messages = webview.elements.get("#messages");
  assert.ok(input && loading && sendButton && messages);

  input.value = "Question sent by the user";
  webview.sendForm();

  assert.deepEqual(JSON.parse(JSON.stringify(webview.postedMessages)), [
    {
      type: "submit",
      requestId: "b94d27b9-934d-3e08-a52e-52d7da7dabfa",
      question: "Question sent by the user"
    }
  ]);
  assert.equal(loading.hidden, false);
  assert.equal(sendButton.disabled, true);

  const untrustedResponse = '<img src=x onerror="run()">';
  webview.receive({
    type: "response",
    requestId: "b94d27b9-934d-3e08-a52e-52d7da7dabfa",
    response: untrustedResponse
  });

  assert.equal(loading.hidden, true);
  assert.equal(sendButton.disabled, false);
  const assistantMessage = messages.children.find(child => child.className === "message assistant");
  assert.ok(assistantMessage);
  assert.equal(assistantMessage.children[1]?.textContent, untrustedResponse);
});

test("webview clears loading and displays a safe error after failure", () => {
  const webview = startWebviewScript();
  const input = webview.elements.get("#message-input");
  const loading = webview.elements.get("#loading");
  const sendButton = webview.elements.get("#send-button");
  const messages = webview.elements.get("#messages");
  assert.ok(input && loading && sendButton && messages);

  input.value = "Question";
  webview.sendForm();
  webview.receive({
    type: "error",
    requestId: "b94d27b9-934d-3e08-a52e-52d7da7dabfa",
    message: "The Space is temporarily unavailable."
  });

  assert.equal(loading.hidden, true);
  assert.equal(sendButton.disabled, false);
  assert.equal(
    messages.children.find(child => child.className === "message error")?.children[1]?.textContent,
    "The Space is temporarily unavailable."
  );
});

test("New Chat cancels the pending response and ignores it if it arrives late", () => {
  const webview = startWebviewScript();
  const input = webview.elements.get("#message-input");
  const loading = webview.elements.get("#loading");
  const messages = webview.elements.get("#messages");
  assert.ok(input && loading && messages);

  input.value = "Question";
  webview.sendForm();
  webview.clickNewChat();

  assert.equal(loading.hidden, true);
  assert.equal(messages.children.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(webview.postedMessages)), [
    {
      type: "submit",
      requestId: "b94d27b9-934d-3e08-a52e-52d7da7dabfa",
      question: "Question"
    },
    {
      type: "cancel",
      requestId: "b94d27b9-934d-3e08-a52e-52d7da7dabfa"
    }
  ]);

  webview.receive({
    type: "response",
    requestId: "b94d27b9-934d-3e08-a52e-52d7da7dabfa",
    response: "Old answer"
  });

  assert.equal(messages.children.length, 1);
  assert.equal(messages.children[0]?.textContent, "Empty state");
});
