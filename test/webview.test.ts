import assert from "node:assert/strict";
import { test } from "node:test";
import { getWebviewHtml } from "../src/webview";

test("webview HTML applies its nonce to inline resources and blocks external sources", () => {
  const nonce = "test-nonce";
  const html = getWebviewHtml(nonce);

  assert.match(html, /default-src 'none'/);
  assert.match(html, /style-src 'nonce-test-nonce'/);
  assert.match(html, /script-src 'nonce-test-nonce'/);
  assert.match(html, /<style nonce="test-nonce">/);
  assert.match(html, /<script nonce="test-nonce">/);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /https?:\/\//);
});

test("webview includes chat controls and renders message text without HTML injection", () => {
  const html = getWebviewHtml("test-nonce");

  assert.match(html, /id="new-chat"/);
  assert.match(html, /id="messages"/);
  assert.match(html, /id="message-input"/);
  assert.match(html, /id="send-button"/);
  assert.match(html, /Temporary placeholder response/);
  assert.match(html, /content\.textContent = text/);
});
