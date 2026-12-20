// Creator credit shown at the bottom of every menu screen.
export const CREATOR = 'Shawnell Harrison';
export const STUDIO = 'Harrison Family Ventures';

export function Credit() {
  return (
    <footer className="credit">
      Created by <b>{CREATOR}</b> · © {new Date().getFullYear()} {STUDIO}
    </footer>
  );
}
