import {
  GradioServiceError
} from "./gradioService";
import { MAX_QUESTION_LENGTH } from "./constants";

interface SubmitMessage {
  type: "submit";
  requestId: string;
  question: string;
}

interface CancelMessage {
  type: "cancel";
  requestId: string;
}

type WebviewMessage = SubmitMessage | CancelMessage;

export type HostMessage =
  | { type: "response"; requestId: string; response: string }
  | { type: "error"; requestId: string; message: string };

type MessageSender = (message: HostMessage) => void | PromiseLike<unknown>;
type QuestionHandler = (question: string) => Promise<string>;
type DiagnosticLogger = (message: string) => void;

export const COMPLETED_REQUEST_CACHE_CAPACITY = 1_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  const actualKeys = Object.keys(value);
  return actualKeys.length === keys.length && keys.every(key => key in value);
}

function parseWebviewMessage(value: unknown): WebviewMessage | undefined {
  if (!isRecord(value) || typeof value.type !== "string") {
    return undefined;
  }

  if (
    value.type === "submit" &&
    hasExactKeys(value, ["type", "requestId", "question"]) &&
    typeof value.requestId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.requestId) &&
    typeof value.question === "string"
  ) {
    return {
      type: "submit",
      requestId: value.requestId,
      question: value.question
    };
  }

  if (
    value.type === "cancel" &&
    hasExactKeys(value, ["type", "requestId"]) &&
    typeof value.requestId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.requestId)
  ) {
    return { type: "cancel", requestId: value.requestId };
  }

  return undefined;
}

function getUserError(error: unknown): string {
  if (error instanceof GradioServiceError) {
    return error.message;
  }
  return "An unexpected error occurred while contacting the FLRRC model. Please try again.";
}

function getDiagnostic(error: unknown): string {
  if (error instanceof GradioServiceError) {
    const detail = error.cause instanceof Error ? `: ${error.cause.message}` : "";
    return `FLRRC ${error.code} error${detail}`;
  }
  return error instanceof Error
    ? `Unexpected FLRRC request error: ${error.message}`
    : "Unexpected FLRRC request error.";
}

export class ChatMessageHandler {
  private readonly activeRequestIds = new Set<string>();
  private readonly invalidatedRequestIds = new Set<string>();
  // Retain a bounded FIFO window for completed IDs to reject recent replays.
  private readonly completedRequestIds = new Set<string>();

  constructor(
    private readonly ask: QuestionHandler,
    private readonly send: MessageSender,
    private readonly log: DiagnosticLogger
  ) {}

  handleMessage(value: unknown): void {
    const message = parseWebviewMessage(value);
    if (!message) {
      this.log("Rejected an invalid message from the FLRRC Engine webview.");
      return;
    }

    if (message.type === "cancel") {
      if (this.activeRequestIds.has(message.requestId)) {
        this.invalidatedRequestIds.add(message.requestId);
      }
      return;
    }

    if (
      this.activeRequestIds.has(message.requestId) ||
      this.completedRequestIds.has(message.requestId)
    ) {
      this.log("Rejected a duplicate FLRRC request ID.");
      return;
    }

    this.activeRequestIds.add(message.requestId);
    if (message.question.trim().length === 0) {
      void this.processError(
        message.requestId,
        "Enter a question before sending it to the FLRRC model."
      );
      return;
    }

    if (message.question.length > MAX_QUESTION_LENGTH) {
      void this.processError(
        message.requestId,
        `Questions must be ${MAX_QUESTION_LENGTH.toLocaleString()} characters or fewer. Shorten your question and try again.`
      );
      return;
    }

    void this.processQuestion(message);
  }

  private async processQuestion(message: SubmitMessage): Promise<void> {
    try {
      const response = await this.ask(message.question);
      if (typeof response !== "string" || response.trim().length === 0) {
        throw new GradioServiceError(
          "invalid-response",
          "The FLRRC model returned an unexpected response. Please try again."
        );
      }

      if (
        this.activeRequestIds.has(message.requestId) &&
        !this.invalidatedRequestIds.has(message.requestId)
      ) {
        await this.sendSafely({
          type: "response",
          requestId: message.requestId,
          response
        });
      }
    } catch (error) {
      this.log(getDiagnostic(error));
      if (
        this.activeRequestIds.has(message.requestId) &&
        !this.invalidatedRequestIds.has(message.requestId)
      ) {
        await this.sendSafely({
          type: "error",
          requestId: message.requestId,
          message: getUserError(error)
        });
      }
    } finally {
      this.completeRequest(message.requestId);
    }
  }

  private async processError(requestId: string, message: string): Promise<void> {
    try {
      if (!this.invalidatedRequestIds.has(requestId)) {
        await this.sendSafely({ type: "error", requestId, message });
      }
    } finally {
      this.completeRequest(requestId);
    }
  }

  private completeRequest(requestId: string): void {
    this.activeRequestIds.delete(requestId);
    this.invalidatedRequestIds.delete(requestId);
    this.completedRequestIds.add(requestId);

    while (this.completedRequestIds.size > COMPLETED_REQUEST_CACHE_CAPACITY) {
      const oldestRequestId = this.completedRequestIds.values().next().value;
      if (oldestRequestId === undefined) {
        break;
      }
      this.completedRequestIds.delete(oldestRequestId);
    }
  }

  private async sendSafely(message: HostMessage): Promise<void> {
    try {
      await this.send(message);
    } catch (error) {
      this.log(getDiagnostic(error));
    }
  }

}
