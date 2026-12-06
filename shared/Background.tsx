import type { BackgroundId } from "@/lib/backgrounds";
import { Ambient, type WordGust } from "./Ambient";

/**
 * The day's scenery, fixed behind the whole page.
 * Phones get a tall picture; tablets and computers (768px and wider) get a wide one.
 * Both are anchored to the bottom so the hills, forest or mountains always show.
 * On top of the still picture, <Ambient> adds the moving parts.
 */
export function Background({ id, word }: { id: BackgroundId; word?: WordGust }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-ink">
      <picture className="block h-full w-full">
        <source media="(min-width: 768px)" srcSet={`/backgrounds/${id}-desktop.svg`} />
        <img src={`/backgrounds/${id}-phone.svg`} alt="" className="h-full w-full object-cover object-bottom" />
      </picture>
      <Ambient id={id} word={word} />
    </div>
  );
}
