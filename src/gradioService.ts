import { Client } from "@gradio/client";
import { MAX_QUESTION_LENGTH } from "./constants";

const SPACE_ID = "bhargavsai2005/flrrc-decision-engine";
const ENDPOINT = "/decide";

export type GradioServiceErrorCode =
  | "invalid-question"
  | "connection"
  | "prediction"
  | "empty-response"
  | "invalid-response";

export class GradioServiceError extends Error {
  constructor(
    readonly code: GradioServiceErrorCode,
    message: string,
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "GradioServiceError";
  }
}

export interface GradioPredictClient {
  predict(endpoint: string, payload: { question: string }): Promise<unknown>;
  close?(): void | Promise<void>;
}

export type GradioClientConnector = () => Promise<GradioPredictClient>;

async function connectToSpace(): Promise<GradioPredictClient> {
  const client = await Client.connect(SPACE_ID);
  return {
    predict: (endpoint, payload) =>
      client.predict<unknown[]>(endpoint, payload),
    close: () => client.close()
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createGradioService(
  connect: GradioClientConnector = connectToSpace
): { ask(question: string): Promise<string>; dispose(): Promise<void> } {
  let clientPromise: Promise<GradioPredictClient> | undefined;
  let activeRequests = 0;
  let disposed = false;
  let disposalStarted = false;
  let disposalPromise: Promise<void> | undefined;
  let resolveDisposal: (() => void) | undefined;
  let rejectDisposal: ((error: unknown) => void) | undefined;

  function startDisposal(): void {
    if (disposalStarted || !disposed || activeRequests > 0) {
      return;
    }

    disposalStarted = true;
    void (async () => {
      const pendingClient = clientPromise;
      clientPromise = undefined;

      try {
        const client = pendingClient ? await pendingClient : undefined;
        await client?.close?.();
        resolveDisposal?.();
      } catch (error) {
        rejectDisposal?.(error);
      }
    })();
  }

  function dispose(): Promise<void> {
    if (!disposalPromise) {
      disposed = true;
      disposalPromise = new Promise<void>((resolve, reject) => {
        resolveDisposal = resolve;
        rejectDisposal = reject;
      });
      startDisposal();
    }

    return disposalPromise;
  }

  async function ask(question: string): Promise<string> {
    if (disposed) {
      throw new GradioServiceError(
        "connection",
        "The FLRRC model connection is shutting down. Restart the extension and try again."
      );
    }

    if (typeof question !== "string" || question.trim().length === 0) {
      throw new GradioServiceError(
        "invalid-question",
        "Enter a question before sending it to the FLRRC model."
      );
    }

    if (question.length > MAX_QUESTION_LENGTH) {
      throw new GradioServiceError(
        "invalid-question",
        `Questions must be ${MAX_QUESTION_LENGTH.toLocaleString()} characters or fewer. Shorten your question and try again.`
      );
    }

    activeRequests += 1;
    try {
      let client: GradioPredictClient;
      try {
        clientPromise ??= connect();
        client = await clientPromise;
      } catch (error) {
        clientPromise = undefined;
        throw new GradioServiceError(
          "connection",
          "Could not connect to the FLRRC Hugging Face Space. Check your internet connection and Space availability, then try again.",
          error
        );
      }

      let result: unknown;
      try {
        result = await client.predict(ENDPOINT, { question });
      } catch (error) {
        throw new GradioServiceError(
          "prediction",
          "The FLRRC model could not complete the request. The Space may be waking up or temporarily unavailable; check your connection and try again.",
          error
        );
      }

      if (!isRecord(result) || !Array.isArray(result.data) || result.data.length !== 1) {
        throw new GradioServiceError(
          "invalid-response",
          "The FLRRC model returned an unexpected response. Please try again."
        );
      }

      const response = result.data[0];
      if (typeof response !== "string") {
        throw new GradioServiceError(
          "invalid-response",
          "The FLRRC model returned an unexpected response. Please try again."
        );
      }

      if (response.trim().length === 0) {
        throw new GradioServiceError(
          "empty-response",
          "The FLRRC model returned an empty response. Please try again."
        );
      }

      return response;
    } finally {
      activeRequests -= 1;
      startDisposal();
    }
  }

  return { ask, dispose };
}
