---
name: tku-components
description: How apps/web organizes and composes React components as families of parts that routes assemble. Use when adding, splitting, or reshaping a component in apps/web, or a variant in packages/ui.
---

# tku-face-id components

Components follow the shape of shadcn's `sidebar.tsx`: a family of small parts that share a name prefix and a context, which callers assemble as children. `components/app-shell/app-sidebar.tsx` is the reference family, and `routes/_app/route.tsx` shows it assembled.

You are done when every exported component starts with its file's family name, each state is its own composition, and each part builds on its `@workspace/ui` counterpart. `src/__tests__/structure.test.ts` checks the names, and its failure names the file to move to.

## Families and files

| What                          | Where                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A family's parts              | one file named after the family. `app-sidebar.tsx` exports `AppSidebar`, `AppSidebarNav`, `AppSidebarAccount` |
| A component of another family | its own file, named after it. `Brackets` lives in `brackets.tsx`, not `panel.tsx`                             |
| An area of one domain         | a subfolder of that feature's `components/`                                                                   |

The family is the file name's first kebab segment in PascalCase: `sign-in-page.tsx` is the `Sign` family, so it exports `SignInPage` and `SignInField`. An `index.tsx` takes its folder's name.

## Compose the parts

The route assembles the shell and passes each feature's piece in:

```tsx
<AppSidebar>
  <AppSidebarHeader />
  <SidebarContent>
    <AppSidebarSearch />
    <AppSidebarNav badges={{ "/members": <MembersCount />, "/settings": <SheetMissingDot /> }} />
    <AppSidebarSwap rail={<TodayRail />}>
      <TodayPanel />
    </AppSidebarSwap>
  </SidebarContent>
  <AppSidebarFooter>
    <AppSidebarFold>
      <SheetStatus />
    </AppSidebarFold>
    <BuildVersion />
    <AppSidebarAccount>{(compact) => <StaffMenu compact={compact} />}</AppSidebarAccount>
  </AppSidebarFooter>
</AppSidebar>
```

- **A state is a composition.** The collapsed rail shows `TodayRail` where `TodayPanel` goes, and the shell stays the same. Both stay mounted, because a part that unmounts on the click cannot animate. Fade rail-only and full-only parts with `rail-show` and `rail-hide`.
- **Read the sidebar's state in the part that needs it.** `AppMain` and `AppSidebarAccount` call `useSidebar`. A route that calls it renders its whole page on every toggle.
- **Content is children.** A part takes `children` where its caller decides what goes inside, as `TopBar` takes the account menu and `TitleBar` the update button.
- **Siblings stay independent.** `SheetStatus` and `BuildVersion` each fetch their own data, and the route places them.
- Split a component into a family once three or more variants render the same layout. A component with one layout stays one component.

## Build on `@workspace/ui`

Each part wraps its shadcn counterpart and adds what only the app knows: `AppSidebarNav` renders `SidebarMenuButton`, and `AppSidebarFooter` renders `SidebarFooter`. When a part has no counterpart, add the shadcn component to `packages/ui` first. Color, typography and hover treatment belong in a `cva` variant there. Layout of the surrounding list belongs in the part's `className`.

## Motion around the sidebar

`lib/glide.ts` slides everything when the sidebar toggles. It lays the page out once in its new state, then moves each part from its old place with a `transform`. Three rules keep that working:

- Set the resting layout for each state and leave the movement to `glide`. A CSS transition on `width`, `height`, `padding` or `margin` fights it, and so does `transition-all`.
- Put `data-frame` on a box that has content and a fill or border, and whose width follows the page. Draw both with `before:` classes, as `Panel` and `TableCell` do. `glide` stretches that `::before`, so the text inside keeps its shape.
- Animate only `transform` and `opacity` during the slide. Any other property makes the browser restyle every sliding part on each frame.

The `motion` journey in `verify-tku-face-id` checks the result.

## Prop shapes

Parts take the types that `services/<domain>/hooks.ts` exports, such as `Member` and `AttendanceRow`, or a `Pick` of one.
