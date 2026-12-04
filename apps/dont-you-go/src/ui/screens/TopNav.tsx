/** Leave on every screen. Esc is bound in App. Pause arrives with task 16.4. */
export function TopNav({ onLeave }: { onLeave: () => void }) {
  return (
    <nav className="dyg-nav" aria-label="Game">
      <button type="button" onClick={onLeave}>
        Leave
      </button>
    </nav>
  );
}
