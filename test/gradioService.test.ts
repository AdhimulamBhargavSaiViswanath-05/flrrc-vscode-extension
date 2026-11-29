import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createGradioService,
  GradioServiceError,
  type GradioPredictClient
} from "../src/gradioService";
import { setImmediate } from "node:timers/promises";
import { MAX_QUESTION_LENGTH } from "../src/constants";

function serviceForResult(data: unknown) {
  const client: GradioPredictClient = {
    predict: async () => ({ data })
  };
  return createGradioService(async () => client);
}

test("service calls /decide with only the submitted question and returns a string", async () => {
  const calls: Array<{ endpoint: string; payload: { question: string } }> = [];
  const service = createGradioService(async () => ({
    predict: async (endpoint, payload) => {
      calls.push({ endpoint, payload });
      return { data: ["A model response"] };
    }
  }));

  assert.equal(await service.ask("The submitted question"), "A model response");
  assert.deepEqual(calls, [
    { endpoint: "/decide", payload: { question: "The submitted question" } }
  ]);
});

test("service preserves JSON-looking model output as plain text", async () => {
  const response = '{ "decision": "accept" }';
  assert.equal(await serviceForResult([response]).ask("Question"), response);
});

test("service preserves malformed JSON-looking model output as plain text", async () => {
  const response = '{"decision": "accept"';
  assert.equal(await serviceForResult([response]).ask("Question"), response);
});

test("service rejects missing and empty output safely", async () => {
  await assert.rejects(
    serviceForResult([]).ask("Question"),
    (error: unknown) =>
      error instanceof GradioServiceError && error.code === "invalid-response"
  );
  await assert.rejects(
    serviceForResult([" \n "]).ask("Question"),
    (error: unknown) =>
      error instanceof GradioServiceError && error.code === "empty-response"
  );
});

test("service rejects empty questions and accepts the maximum question length", async () => {
  let submittedQuestion = "";
  const service = createGradioService(async () => ({
    predict: async (_endpoint, payload) => {
      submittedQuestion = payload.question;
      return { data: ["accepted"] };
    }
  }));

  await assert.rejects(
    service.ask(""),
    (error: unknown) =>
      error instanceof GradioServiceError && error.code === "invalid-question"
  );
  await assert.rejects(
    service.ask(" \t\n "),
    (error: unknown) =>
      error instanceof GradioServiceError && error.code === "invalid-question"
  );
  assert.equal(await service.ask("q".repeat(MAX_QUESTION_LENGTH)), "accepted");
  assert.equal(submittedQuestion.length, MAX_QUESTION_LENGTH);
});

test("service rejects oversized questions before connecting to Gradio", async () => {
  let connectionCount = 0;
  const service = createGradioService(async () => {
    connectionCount += 1;
    return { predict: async () => ({ data: ["unexpected"] }) };
  });

  await assert.rejects(
    service.ask("q".repeat(MAX_QUESTION_LENGTH + 1)),
    (error: unknown) =>
      error instanceof GradioServiceError &&
      error.code === "invalid-question" &&
      error.message.includes(MAX_QUESTION_LENGTH.toLocaleString())
  );
  assert.equal(connectionCount, 0);
});

test("service rejects unexpected SDK result structures safely", async () => {
  await assert.rejects(
    serviceForResult({ output: "not the documented data array" }).ask("Question"),
    (error: unknown) =>
      error instanceof GradioServiceError && error.code === "invalid-response"
  );
  await assert.rejects(
    serviceForResult([123]).ask("Question"),
    (error: unknown) =>
      error instanceof GradioServiceError && error.code === "invalid-response"
  );
});

test("service disposal is safe before connecting and is idempotent", async () => {
  let connectionCount = 0;
  const service = createGradioService(async () => {
    connectionCount += 1;
    return { predict: async () => ({ data: ["response"] }) };
  });

  await service.dispose();
  await service.dispose();
  assert.equal(connectionCount, 0);
});

test("service closes its client once after active requests finish", async () => {
  const resolvePredictions: Array<(value: unknown) => void> = [];
  let closeCount = 0;
  const service = createGradioService(async () => ({
    predict: () =>
      new Promise(resolve => {
        resolvePredictions.push(resolve);
      }),
    close: () => {
      closeCount += 1;
    }
  }));

  const firstAnswer = service.ask("First question");
  const secondAnswer = service.ask("Second question");
  await setImmediate();
  assert.equal(resolvePredictions.length, 2);

  let disposalFinished = false;
  const disposal = service.dispose().then(() => {
    disposalFinished = true;
  });
  await Promise.resolve();
  assert.equal(disposalFinished, false);
  assert.equal(closeCount, 0);

  resolvePredictions[0]?.({ data: ["first response"] });
  assert.equal(await firstAnswer, "first response");
  await Promise.resolve();
  assert.equal(disposalFinished, false);
  assert.equal(closeCount, 0);

  resolvePredictions[1]?.({ data: ["second response"] });
  assert.equal(await secondAnswer, "second response");
  await disposal;
  await service.dispose();
  assert.equal(closeCount, 1);
});

test("failed connection can be disposed without leaking a client", async () => {
  let connectionCount = 0;
  const service = createGradioService(async () => {
    connectionCount += 1;
    throw new Error("connection failed");
  });

  await assert.rejects(service.ask("Question"));
  await service.dispose();
  assert.equal(connectionCount, 1);
});

test("service reports connection and prediction failures without exposing causes to users", async () => {
  const connectionFailure = createGradioService(async () => {
    throw new Error("private low-level connection detail");
  });
  await assert.rejects(
    connectionFailure.ask("Question"),
    (error: unknown) =>
      error instanceof GradioServiceError &&
      error.code === "connection" &&
      !error.message.includes("private low-level")
  );

  const predictionFailure = createGradioService(async () => ({
    predict: async () => {
      throw new Error("private low-level prediction detail");
    }
  }));
  await assert.rejects(
    predictionFailure.ask("Question"),
    (error: unknown) =>
      error instanceof GradioServiceError &&
      error.code === "prediction" &&
      !error.message.includes("private low-level")
  );
});
