import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  xsrfCookieName: "csrftoken",
  xsrfHeaderName: "X-CSRFToken",
});

const NO_REFRESH_URLS = ["/auth/login/", "/auth/register/", "/auth/refresh/", "/auth/logout/"];


let refreshInProgress: Promise<unknown> | null = null;


api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;

    const canRetry =
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !NO_REFRESH_URLS.includes(original.url ?? "");

    if (!canRetry) {
      return Promise.reject(error);
    }

    original._retried = true;
    try {
      refreshInProgress ??= api.post("/auth/refresh/").finally(() => {
        refreshInProgress = null;
      });
      await refreshInProgress;
      return api(original);
    } catch {
      window.dispatchEvent(new Event("auth-expired"));
      return Promise.reject(error);
    }
  }
);

export default api;