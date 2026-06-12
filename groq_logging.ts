import * as fs from "node:fs/promises";
import * as path from "node:path";

/**
 * Simple wrapper for Groq HTTP requests that logs each call.
 *
 * Parameters:
 *   - url: string – endpoint URL (e.g. "https://api.groq.com/v1/chat/completions")
 *   - payload: any – JSON‑serialisable request body
 *   - options?: RequestInit – fetch options (method, headers, etc.)
 *
 * The function performs the fetch, records the request metadata and response
 * status (including 429 rate‑limit hits) to `logs/groq_requests.log` as a JSON‑lines
 * entry, and returns the parsed JSON response.
 */
export async function groqFetch(
  url: string,
  payload: any,
  options: RequestInit = {},
): Promise<any> {
  const start = new Date();
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    body: JSON.stringify(payload),
    ...options,
  });
  const status = response.status;
  const data = await response.json();

  // Ensure logs directory exists
  const logDir = path.resolve("logs");
  await fs.mkdir(logDir, { recursive: true });
  const logPath = path.join(logDir, "groq_requests.log");

  const logEntry = {
    timestamp: start.toISOString(),
    endpoint: new URL(url).pathname,
    model: payload?.model ?? null,
    status,
    tokens: data?.usage?.total_tokens ?? null,
  };
  await fs.appendFile(logPath, JSON.stringify(logEntry) + "\n", "utf-8");

  if (!response.ok) {
    // Throw to allow caller to handle errors (including rate‑limit)
    const err = new Error(`Groq request failed with status ${status}`);
    // @ts-ignore attach response data for debugging
    err.response = data;
    throw err;
  }
  return data;
}
