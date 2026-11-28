import axios from "axios";


export interface ApiError {
  message: string;                  
  fields: Record<string, string>;   
}

export function parseApiError(error: unknown): ApiError {
  if (!axios.isAxiosError(error)) {
    return { message: "Something went wrong. Please try again.", fields: {} };
  }
  if (!error.response) {
    return { message: "Cannot reach the server. Is the backend running?", fields: {} };
  }

  const data = error.response.data;
  if (data && typeof data === "object") {
    if (typeof data.detail === "string") {
      return { message: data.detail, fields: {} };
    }
    const fields: Record<string, string> = {};
    for (const [name, value] of Object.entries(data)) {
      fields[name] = Array.isArray(value) ? String(value[0]) : String(value);
    }
    if (Object.keys(fields).length > 0) {
      return { message: "Please fix the highlighted fields.", fields };
    }
  }
  return { message: "Something went wrong. Please try again.", fields: {} };
}