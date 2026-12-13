import type { BackgroundId } from "@/lib/backgrounds";
import { Ambient, type WordGust } from "./Ambient";
import { Winter } from "./Winter";

/**
 * The day's scenery, fixed behind the whole page.
 * Phones get a tall picture; tablets and computers (768px and wider) get a wide one.
 * Both are anchored to the bottom so the hills, forest or mountains always show.
 * On top of the still picture, <Ambient> adds the moving parts, and in the holiday season
 * <Winter> adds snow and decorations.
 */
export function Background({ id, word, holiday = false }: { id: BackgroundId; word?: WordGust; holiday?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-ink">
      <picture className="block h-full w-full">
        <source media="(min-width: 768px)" srcSet={`/backgrounds/${id}-desktop.svg`} />
        <img src={`/backgrounds/${id}-phone.svg`} alt="" className="h-full w-full object-cover object-bottom" />
      </picture>
      <Ambient id={id} word={word} holiday={holiday} />
      {/* Dec 1 – Jan 6: snow, lights, a tree, a snowman and Santa's sleigh */}
      {holiday && <Winter id={id} />}
    </div>
  );
}
