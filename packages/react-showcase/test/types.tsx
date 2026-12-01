// Type tests of the presets' entries: what a typed React project on a preset must be able to write, and what it must
// not. Compiled by `pnpm --filter @tanrei/react-showcase test` (never run): an expected error that stops being one fails
// the compile. The packages are imported by their names, as a product imports them: the types are the built ones
// (`pnpm build` first, of @tanrei/react and of this package), through the entries of package.json `exports`.
import { TextField } from '@tanrei/react';
import * as all from '@tanrei/react/all';
import { FabMenu, FabMenuItem, SegmentedButton, TextField as M3TextField, missingWords, setWords, type TanreiEvent, type TanreiWords } from '@tanrei/react-showcase/m3-like';
import { SegmentedButton as CupertinoSegmentedButton } from '@tanrei/react-showcase/cupertino';
// @ts-expect-error cupertino has the segmented button and not the FAB menu
import { FabMenu as NoCupertinoFabMenu } from '@tanrei/react-showcase/cupertino';

declare function use(...values: unknown[]): void;
use(NoCupertinoFabMenu, missingWords, setWords);

// A preset's entry is that system's components (packages/react/scripts/entries.js, from the components manifests):
// what the system leaves out is not there, and a variant value it leaves out is not a value of the prop there. The
// components are @tanrei/react's own: the same wrapper, typed for the system.
export const systems = (
  <>
    {/* @ts-expect-error the default system leaves the outlined field out */}
    <TextField label="Name" variant="outlined" />
    <M3TextField label="Name" variant="outlined" />
    <all.TextField label="Name" variant="outlined" />
    <FabMenu label="Create" variant="tonal">
      <FabMenuItem label="Note" />
    </FabMenu>
    <SegmentedButton label="View" />
    <CupertinoSegmentedButton label="View" />
  </>
);

// Every entry exports the words and the event type, as @tanrei/react's do.
use(setWords satisfies (words: TanreiWords) => void);
export const changed = (event: TanreiEvent<HTMLElement>) => use(event.currentTarget);
