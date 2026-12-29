import { ConvexError } from "convex/values";

export interface Refused {
  /** Set when the server gave a reason; null when something unexpected went wrong. */
  code: string | null;
  message: string;
}

export const refusal = (error: unknown): Refused => {
  if (error instanceof ConvexError) {
    const data = error.data as { code?: unknown; message?: unknown } | null;
    if (data && typeof data.code === "string" && typeof data.message === "string") {
      return { code: data.code, message: data.message };
    }
  }
  return { code: null, message: "Something went wrong. Please try again." };
};
