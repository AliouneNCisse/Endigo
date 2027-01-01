/**
 * Facts Wendy shares now and then ("Did you know…"). Each was checked against a
 * reliable source (listed beside it) before being added. Keep them short: they
 * appear in a small speech bubble.
 */
export const WENDY_FACTS: string[] = [
  // Guinness World Records: fastest-growing mammalian tissue
  "Deer antlers are the fastest-growing tissue of any mammal: up to 2.5 cm (about an inch) a day.",
  // Guinness World Records; Outdoor Life
  "Deer shed their antlers every year and grow a whole new set.",
  // Guinness World Records
  "Reindeer are the only deer where both males and females grow antlers.",
  // Tøien et al., Science 2011 (PubMed 21330544)
  "A hibernating black bear's heart can slow from about 55 beats a minute to as few as 9.",
  // Hedgehog Street (People's Trust for Endangered Species)
  "An adult hedgehog has between 5,000 and 7,000 spines.",
  // DLR (German Aerospace Center): green auroras
  "Green northern lights glow from oxygen atoms about 100 to 120 km above the ground.",
  // DLR: red and green auroras both come from oxygen
  "Red and green auroras both come from oxygen, just in different energy states.",
  // National Geographic; Audubon
  "Owls can't move their eyes in their sockets, so they turn their heads up to 270°.",
  // Oxford English Dictionary via NPR (2011)
  'The verb "run" has 645 different meanings in the Oxford English Dictionary.',
  // Common reference (Britannica: bats)
  "Bats are the only mammals that can truly fly.",
  // Merriam-Webster: tittle
  "The dot over a lowercase i or j is called a tittle.",
  // Etymology: Greek alpha + beta
  '"Alphabet" comes from alpha and beta, the first two letters of the Greek alphabet.',
  // Letter frequency in English text
  "E is the most common letter in English.",
  // Firefly bioluminescence ("cold light")
  "A firefly's glow gives off almost no heat. It's called cold light.",
  // Merriam-Webster: octothorpe
  'The # symbol is also called an octothorpe.',
  // Audubon: owl flight feathers
  "Owls fly almost silently thanks to soft, fringed edges on their feathers.",
];

let bag: number[] = [];

/**
 * Behavior: Picks a random fact, never repeating one until all have been shown.
 * Exceptions: None.
 * Returns: The fact.
 * Parameters: None.
 */
export function nextWendyFact(): string {
  if (bag.length === 0) {
    bag = WENDY_FACTS.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  return WENDY_FACTS[bag.pop()!];
}
