/**
 * Dev-only mock API dispatcher. Loaded lazily so the seed data is tree-shaken
 * out of production builds (gated by env.ts: mockEnabled).
 */
import { handle, type MockRequest, type MockResponse } from "./handlers";

export async function mockFetch(
  method: string,
  path: string,
  body: Record<string, unknown> | undefined,
  headers: Record<string, string>,
  actor: string,
  can: (permission: string) => boolean
): Promise<MockResponse> {
  const req: MockRequest = { method, path, body, headers, actor, can };
  return handle(req);
}
