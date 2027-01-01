import type { ErrorResponse } from "../shared/api";

export const errorBody = (code: string, message: string): ErrorResponse => ({ error: { code, message } });
