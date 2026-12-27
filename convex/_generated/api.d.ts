/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as analytics from "../analytics.js";
import type * as analyticsCache from "../analyticsCache.js";
import type * as analyticsHelpers from "../analyticsHelpers.js";
import type * as climbs from "../climbs.js";
import type * as finance from "../finance.js";
import type * as sendExpense from "../sendExpense.js";
import type * as migrations from "../migrations.js";
import type * as notes from "../notes.js";
import type * as training from "../training.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  analytics: typeof analytics;
  analyticsCache: typeof analyticsCache;
  analyticsHelpers: typeof analyticsHelpers;
  climbs: typeof climbs;
  finance: typeof finance;
  sendExpense: typeof sendExpense;
  migrations: typeof migrations;
  notes: typeof notes;
  training: typeof training;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
