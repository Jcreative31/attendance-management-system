/** Typed API client for the users module. Permissions come from the role, enforced by the API. */
import { http, qs } from "@/lib/api";
import type { PageParams, Paginated } from "@/types/api";
import type { User } from "@/types/domain";
import type { UserInput } from "./types";

export function listUsers(params: PageParams = {}): Promise<Paginated<User>> {
  return http.get(
    `/users${qs({ page: params.page, page_size: params.page_size, search: params.search })}`
  );
}

export function createUser(input: UserInput): Promise<User> {
  return http.post<User>("/users", input);
}

export function updateUser(id: string, input: Partial<UserInput>): Promise<User> {
  return http.put<User>(`/users/${encodeURIComponent(id)}`, input);
}

export function deleteUser(id: string): Promise<{ ok: boolean }> {
  return http.del<{ ok: boolean }>(`/users/${encodeURIComponent(id)}`);
}
