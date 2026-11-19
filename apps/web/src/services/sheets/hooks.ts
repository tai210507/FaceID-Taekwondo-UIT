import { api } from "@workspace/backend/convex/_generated/api";
import { useAction } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import type { FunctionReturnType } from "convex/server";

/** The connected Google Sheet, null when none is connected, undefined until the query answers. */
export const useCurrentSheet = () => useQuery(api.sheets.queries.current);

export const useCheckSheet = () => useAction(api.sheets.actions.check);

export const usePreviewSheet = () => useAction(api.sheets.actions.preview);

/** A checked Sheet target, with the settings version a switch to it must expect. */
export type SheetPreview = FunctionReturnType<typeof api.sheets.actions.preview>;

export const useSwitchSheet = () => useAction(api.sheets.actions.switchSheet);

/** Everyone listed in the connected Sheet, read on demand because it goes to Google. */
export const useSheetPeople = () => useAction(api.sheets.actions.people);

export type SheetPerson = FunctionReturnType<typeof api.sheets.actions.people>[number];

export const usePlanSheetPerson = () => useAction(api.sheets.actions.planPerson);

export const useAddSheetPerson = () => useAction(api.sheets.actions.addPerson);

export const spreadsheetUrl = (spreadsheetId: string) =>
  `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
