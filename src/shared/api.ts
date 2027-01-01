export interface SessionResponse {
  github_user_id: number;
  csrf_token: string;
}

export interface ErrorResponse {
  error: { code: string; message: string };
}
