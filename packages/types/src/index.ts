export type { BusinessConfig, Theme, RetailEvent } from "@retail/validation";
import type { components } from "./generated";
export type { components } from "./generated";
export type Product = components["ProductResponse"];
export type ProductPage = components["ProductPage"];
export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
}
