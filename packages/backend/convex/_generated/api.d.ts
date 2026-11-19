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
import type * as attendance_mutations from "../attendance/mutations.js";
import type * as attendance_queries from "../attendance/queries.js";
import type * as attendance_tables from "../attendance/tables.js";
import type * as auth_betterAuth from "../auth/betterAuth.js";
import type * as healthCheck from "../healthCheck.js";
import type * as http from "../http.js";
import type * as members from "../members.js";
import type * as members_actions from "../members/actions.js";
import type * as members_domain_enrollment from "../members/domain/enrollment.js";
import type * as members_mutations from "../members/mutations.js";
import type * as members_queries from "../members/queries.js";
import type * as members_tables from "../members/tables.js";
import type * as shared_clubDate from "../shared/clubDate.js";
import type * as shared_errors from "../shared/errors.js";
import type * as sheets from "../sheets.js";
import type * as sheets_actions from "../sheets/actions.js";
import type * as sheets_domain_grid from "../sheets/domain/grid.js";
import type * as sheets_google_client from "../sheets/google/client.js";
import type * as sheets_google_tab from "../sheets/google/tab.js";
import type * as sheets_lease from "../sheets/lease.js";
import type * as sheets_mutations from "../sheets/mutations.js";
import type * as sheets_queries from "../sheets/queries.js";
import type * as sheets_sync from "../sheets/sync.js";
import type * as sheets_tables from "../sheets/tables.js";
import type * as staff from "../staff.js";
import type * as staff_access from "../staff/access.js";
import type * as staff_admin from "../staff/admin.js";
import type * as staff_queries from "../staff/queries.js";
import type * as staff_tables from "../staff/tables.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  attendance: typeof attendance;
  "attendance/mutations": typeof attendance_mutations;
  "attendance/queries": typeof attendance_queries;
  "attendance/tables": typeof attendance_tables;
  "auth/betterAuth": typeof auth_betterAuth;
  healthCheck: typeof healthCheck;
  http: typeof http;
  members: typeof members;
  "members/actions": typeof members_actions;
  "members/domain/enrollment": typeof members_domain_enrollment;
  "members/mutations": typeof members_mutations;
  "members/queries": typeof members_queries;
  "members/tables": typeof members_tables;
  "shared/clubDate": typeof shared_clubDate;
  "shared/errors": typeof shared_errors;
  sheets: typeof sheets;
  "sheets/actions": typeof sheets_actions;
  "sheets/domain/grid": typeof sheets_domain_grid;
  "sheets/google/client": typeof sheets_google_client;
  "sheets/google/tab": typeof sheets_google_tab;
  "sheets/lease": typeof sheets_lease;
  "sheets/mutations": typeof sheets_mutations;
  "sheets/queries": typeof sheets_queries;
  "sheets/sync": typeof sheets_sync;
  "sheets/tables": typeof sheets_tables;
  staff: typeof staff;
  "staff/access": typeof staff_access;
  "staff/admin": typeof staff_admin;
  "staff/queries": typeof staff_queries;
  "staff/tables": typeof staff_tables;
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
