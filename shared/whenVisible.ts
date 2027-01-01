/**
 * Behavior: Does something now if the page can be seen, or else as soon as the player is back.
 *   Browsers don't start animations on a hidden page, but timers keep going, so anything that set
 *   off while the player was away would be taken off the screen halfway.
 * Exceptions: None.
 * Returns: A function that cancels it, if it hasn't happened yet.
 * Parameters:
 *   run - what to do
 */
export function whenVisible(run: () => void): () => void {
  if (!document.hidden) {
    run();
    return () => {};
  }
  const check = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", check);
    run();
  };
  document.addEventListener("visibilitychange", check);
  return () => document.removeEventListener("visibilitychange", check);
}
