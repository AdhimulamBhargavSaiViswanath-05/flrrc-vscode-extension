import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import {
  ChatMessageHandler,
  COMPLETED_REQUEST_CACHE_CAPACITY,
  type HostMessage
} from "../src/chatMessageHandler";
import { MAX_QUESTION_LENGTH } from "../src/constants";

const requestId = "b94d27b9-934d-4e08-a52e-52d7da7dabfa";

function makeRequestId(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, "0")}`;
}

async function flushPendingWork(): Promise<void> {
  await setImmediate();
}

test("handler rejects unsupported and extra Webview message fields", () => {
  let askCount = 0;
  const diagnostics: string[] = [];
  const handler = new ChatMessageHandler(
    async () => {
      askCount += 1;
      return "response";
    },
    () => undefined,
    diagnostic => diagnostics.push(diagnostic)
  );

  handler.handleMessage({ type: "executeCommand", command: "workbench.action.files.openFile" });
  handler.handleMessage({ type: "submit", requestId, question: "Question", workspace: "secret" });

  assert.equal(askCount, 0);
  assert.equal(diagnostics.length, 2);
});

test("handler passes only the submitted question and returns the model response", async () => {
  const questions: string[] = [];
  const sent: HostMessage[] = [];
  const handler = new ChatMessageHandler(
    async question => {
      questions.push(question);
      return "Model response";
    },
    message => {
      sent.push(message);
    },
    () => undefined
  );

  handler.handleMessage({ type: "submit", requestId, question: "Only this question" });
  await flushPendingWork();

  assert.deepEqual(questions, ["Only this question"]);
  assert.deepEqual(sent, [
    { type: "response", requestId, response: "Model response" }
  ]);
});

test("handler returns a safe error response and logs diagnostics on failure", async () => {
  const sent: HostMessage[] = [];
  const diagnostics: string[] = [];
  const handler = new ChatMessageHandler(
    async () => {
      throw new Error("internal detail");
    },
    message => {
      sent.push(message);
    },
    diagnostic => diagnostics.push(diagnostic)
  );

  handler.handleMessage({ type: "submit", requestId, question: "Question" });
  await flushPendingWork();

  assert.deepEqual(sent, [
    {
      type: "error",
      requestId,
      message: "An unexpected error occurred while contacting the FLRRC model. Please try again."
    }
  ]);
  assert.deepEqual(diagnostics, ["Unexpected FLRRC request error: internal detail"]);
});

test("cancel invalidates a request and suppresses its late response", async () => {
  let resolveAnswer: ((response: string) => void) | undefined;
  const sent: HostMessage[] = [];
  const handler = new ChatMessageHandler(
    () =>
      new Promise<string>(resolve => {
        resolveAnswer = resolve;
      }),
    message => {
      sent.push(message);
    },
    () => undefined
  );

  handler.handleMessage({ type: "submit", requestId, question: "Question" });
  handler.handleMessage({ type: "cancel", requestId });
  handler.handleMessage({ type: "submit", requestId, question: "Duplicate while active" });
  assert.ok(resolveAnswer);
  resolveAnswer("Late answer");
  await flushPendingWork();

  assert.deepEqual(sent, []);
});

test("handler returns an error for blank questions without calling the model", async () => {
  let askCount = 0;
  const sent: HostMessage[] = [];
  const handler = new ChatMessageHandler(
    async () => {
      askCount += 1;
      return "response";
    },
    message => {
      sent.push(message);
    },
    () => undefined
  );

  handler.handleMessage({ type: "submit", requestId, question: " \t " });
  await flushPendingWork();

  assert.equal(askCount, 0);
  assert.deepEqual(sent, [
    {
      type: "error",
      requestId,
      message: "Enter a question before sending it to the FLRRC model."
    }
  ]);
});

test("handler accepts a maximum-length question and rejects oversized input before the model", async () => {
  const receivedQuestions: string[] = [];
  const sent: HostMessage[] = [];
  const handler = new ChatMessageHandler(
    async question => {
      receivedQuestions.push(question);
      return "response";
    },
    message => {
      sent.push(message);
    },
    () => undefined
  );

  handler.handleMessage({
    type: "submit",
    requestId,
    question: "q".repeat(MAX_QUESTION_LENGTH)
  });
  await flushPendingWork();

  const oversizedRequestId = makeRequestId(1);
  handler.handleMessage({
    type: "submit",
    requestId: oversizedRequestId,
    question: "q".repeat(MAX_QUESTION_LENGTH + 1)
  });
  await flushPendingWork();

  assert.deepEqual(receivedQuestions, ["q".repeat(MAX_QUESTION_LENGTH)]);
  assert.deepEqual(sent, [
    { type: "response", requestId, response: "response" },
    {
      type: "error",
      requestId: oversizedRequestId,
      message: `Questions must be ${MAX_QUESTION_LENGTH.toLocaleString()} characters or fewer. Shorten your question and try again.`
    }
  ]);
});

test("different request IDs can run concurrently", async () => {
  const resolvers = new Map<string, (response: string) => void>();
  const sent: HostMessage[] = [];
  const handler = new ChatMessageHandler(
    question =>
      new Promise(resolve => {
        resolvers.set(question, resolve);
      }),
    message => {
      sent.push(message);
    },
    () => undefined
  );

  const secondRequestId = makeRequestId(2);
  handler.handleMessage({ type: "submit", requestId, question: "first" });
  handler.handleMessage({ type: "submit", requestId: secondRequestId, question: "second" });
  await setImmediate();

  assert.equal(resolvers.size, 2);
  resolvers.get("second")?.("second response");
  resolvers.get("first")?.("first response");
  await flushPendingWork();

  assert.deepEqual(sent, [
    { type: "response", requestId: secondRequestId, response: "second response" },
    { type: "response", requestId, response: "first response" }
  ]);
});

test("duplicate active and recently completed request IDs are rejected", async () => {
  let resolveAnswer: ((response: string) => void) | undefined;
  let askCount = 0;
  const diagnostics: string[] = [];
  const handler = new ChatMessageHandler(
    () => {
      askCount += 1;
      return new Promise(resolve => {
        resolveAnswer = resolve;
      });
    },
    () => undefined,
    diagnostic => diagnostics.push(diagnostic)
  );

  handler.handleMessage({ type: "submit", requestId, question: "Question" });
  handler.handleMessage({ type: "submit", requestId, question: "Active duplicate" });
  assert.equal(askCount, 1);

  assert.ok(resolveAnswer);
  resolveAnswer("response");
  await flushPendingWork();
  handler.handleMessage({ type: "submit", requestId, question: "Completed duplicate" });

  assert.equal(askCount, 1);
  assert.equal(diagnostics.length, 2);
});

test("completed request ID cache evicts old IDs and remains bounded", async () => {
  let askCount = 0;
  const handler = new ChatMessageHandler(
    async () => {
      askCount += 1;
      return "response";
    },
    () => undefined,
    () => undefined
  );

  for (let index = 0; index <= COMPLETED_REQUEST_CACHE_CAPACITY; index += 1) {
    handler.handleMessage({
      type: "submit",
      requestId: makeRequestId(index),
      question: "Question"
    });
  }
  await flushPendingWork();
  assert.equal(askCount, COMPLETED_REQUEST_CACHE_CAPACITY + 1);

  handler.handleMessage({
    type: "submit",
    requestId: makeRequestId(0),
    question: "Previously evicted ID"
  });
  await flushPendingWork();
  assert.equal(askCount, COMPLETED_REQUEST_CACHE_CAPACITY + 2);
});
