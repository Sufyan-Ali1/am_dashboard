export { businessConfigSchema } from "@retail/validation";
export const configurationQueryKey = ["business-config"] as const;
export const pollingIntervalMs = 30_000;

export const defaultApiBase = "http://localhost:8000/api/v1";
