// Matching DLC a PC found in a game's folder to the DLC packages on the server, by name.

const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]+/g) ?? [];

/**
 * A DLC's own name without the game's in front: "The Witcher 3: Wild Hunt - Hearts of Stone"
 * for "The Witcher 3 Wild Hunt" is "hearts of stone". Store names usually lead with the game's.
 */
export function dlcShortName(dlcName: string, gameTitle: string): string {
  const dlc = words(dlcName);
  const game = words(gameTitle);
  let i = 0;
  while (i < dlc.length && i < game.length && dlc[i] === game[i]) i++;
  // Only a whole game title counts as the prefix ("Hades" in "Hades II Soundtrack" doesn't).
  const short = i === game.length || i >= 2 ? dlc.slice(i) : dlc;
  return (short.length ? short : dlc).join(" ");
}

/** Whether a package's name (or file name) names this DLC. */
export function packageNamesDlc(packageTitle: string, dlcName: string, gameTitle: string): boolean {
  const pkg = ` ${words(packageTitle).join(" ")} `;
  const short = dlcShortName(dlcName, gameTitle);
  return !!short && pkg.includes(` ${short} `);
}
