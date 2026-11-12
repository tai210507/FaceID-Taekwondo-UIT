import { defineSchema } from "convex/server";

import { attendanceTables } from "./attendance/tables";
import { memberTables } from "./members/tables";
import { sheetTables } from "./sheets/tables";
import { staffTables } from "./staff/tables";

export default defineSchema({
  ...staffTables,
  ...memberTables,
  ...attendanceTables,
  ...sheetTables,
});
