import { createContext, type RefObject } from "react";

/** The stream and editable composer in one conversation pane share this target. */
export const QuoteSelectionContext = createContext<RefObject<
  ((text: string) => void) | null
> | null>(null);
