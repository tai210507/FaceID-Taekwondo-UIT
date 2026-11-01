/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as attendance from "../attendance.js";
import type * as auth from "../auth.js";
import type * as healthCheck from "../healthCheck.js";
import type * as http from "../http.js";
import type * as lib_clubDate from "../lib/clubDate.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_sheetGrid from "../lib/sheetGrid.js";
import type * as members from "../members.js";
import type * as sheets from "../sheets.js";
import type * as staff from "../staff.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  attendance: typeof attendance;
  auth: typeof auth;
  healthCheck: typeof healthCheck;
  http: typeof http;
  "lib/clubDate": typeof lib_clubDate;
  "lib/errors": typeof lib_errors;
  "lib/sheetGrid": typeof lib_sheetGrid;
  members: typeof members;
  sheets: typeof sheets;
  staff: typeof staff;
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

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
  sheetWrites: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"sheetWrites">;
};
