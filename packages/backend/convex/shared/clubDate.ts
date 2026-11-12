// Asia/Ho_Chi_Minh is UTC+7 with no daylight saving, so a fixed offset is exact and needs no ICU data.
const OFFSET_MS = 7 * 60 * 60 * 1000;

/** The club's calendar day for a timestamp, as YYYY-MM-DD. */
export const clubDate = (ms: number = Date.now()) =>
  new Date(ms + OFFSET_MS).toISOString().slice(0, 10);

/** YYYY-MM-DD as the DD/MM/YYYY header the club's Google Sheet uses. */
export const sheetHeaderDate = (isoDate: string) => isoDate.split("-").reverse().join("/");
