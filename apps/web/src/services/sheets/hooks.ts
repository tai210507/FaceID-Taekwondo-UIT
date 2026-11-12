import { api } from "@workspace/backend/convex/_generated/api";
import { useAction, useQuery } from "convex/react";

/** The connected Google Sheet, null when none is connected, undefined until the query answers. */
export const useCurrentSheet = () => useQuery(api.sheets.current);

export const useCheckSheet = () => useAction(api.sheets.check);

export const usePreviewSheet = () => useAction(api.sheets.preview);

export const useSwitchSheet = () => useAction(api.sheets.switchSheet);

export const usePlanSheetPerson = () => useAction(api.sheets.planPerson);

export const useAddSheetPerson = () => useAction(api.sheets.addPerson);

export const spreadsheetUrl = (spreadsheetId: string) =>
  `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
