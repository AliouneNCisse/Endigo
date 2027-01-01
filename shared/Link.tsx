"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * A link that loads its page once the player reaches for it: pointing at it, touching it, or getting
 * to it with the keyboard. That's a moment before the tap lands, so it opens as fast as if it had
 * been loaded all along, and nobody downloads pages they never open.
 *
 * Use this instead of next/link, which loads every page it can see a link to. Somewhere the player is
 * very likely to go next can still ask for that with `eager`.
 */
export default function Link({ eager = false, onPointerEnter, onTouchStart, onFocus, ...props }: Omit<ComponentProps<typeof NextLink>, "prefetch"> & { eager?: boolean }) {
  const [reached, setReached] = useState(eager);
  return (
    <NextLink
      {...props}
      prefetch={reached ? null : false}
      onPointerEnter={(e) => {
        setReached(true);
        onPointerEnter?.(e);
      }}
      onTouchStart={(e) => {
        setReached(true);
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        setReached(true);
        onFocus?.(e);
      }}
    />
  );
}
