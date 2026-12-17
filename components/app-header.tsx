import { ThemeToggle } from "./theme-toggle";

export function AppHeader() {
  return (
    <header className="main-header">
      <a className="top-brand" href="/">
        <span className="mini-mark" aria-hidden="true" />
        <span>PASCAL 83</span>
      </a>
      <ThemeToggle inline />
    </header>
  );
}
