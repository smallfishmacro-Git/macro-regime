import { createPortal } from "react-dom";

/** What the open tab says now, written at the end of the headline. */
export default function State({ slot, children }) {
  return slot ? createPortal(children, slot) : null;
}
