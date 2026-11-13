/** The HTML first frame (closed book) fades out once the game has painted its desk. */
export function dismissCover(): void {
  const el = document.getElementById('cover');
  if (!el || el.classList.contains('gone')) return;
  el.classList.add('gone');
  window.setTimeout(() => el.remove(), 400);
}
