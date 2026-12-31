import { createContext } from 'react';

/**
 * Whether something is open on top of the tabs. A context, so opening a sheet only re-renders
 * what asks for this. Drawing the whole screen again would make the sheet stutter as it slides.
 */
export const Covered = createContext(false);
