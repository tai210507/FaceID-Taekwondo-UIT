import * as React from "react";
import { cn } from "cn";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div data-slot="table-container" className="relative overflow-x-auto">
      <table
        data-slot="table"
        className={cn("w-full border-separate border-spacing-0 caption-bottom text-xs", className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={className} {...props} />;
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child>td]:pb-2 [&_tr:last-child>td]:before:border-b-0", className)}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)}
      {...props}
    />
  );
}

// Each cell draws its part of the row's line and fill, since a table row cannot hold a `::before` box of its own. Bottom padding holds the line's 1px.
const CELL_FRAME =
  "before:border-b before:transition-colors before:duration-150 group-hover/row:before:transition-none";

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn("group/row", className)} {...props} />;
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      data-frame
      className={cn(
        CELL_FRAME,
        "h-10.25 px-2 pb-px text-left align-middle font-medium whitespace-nowrap text-foreground has-[[role=checkbox]]:pr-0 dark:before:bg-muted/50",
        className
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      data-frame
      className={cn(
        CELL_FRAME,
        "p-2 pb-2.25 align-middle whitespace-nowrap group-hover/row:before:bg-muted/50 group-has-aria-expanded/row:before:bg-muted/50 group-data-[state=selected]/row:before:bg-muted has-[[role=checkbox]]:pr-0",
        className
      )}
      {...props}
    />
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
