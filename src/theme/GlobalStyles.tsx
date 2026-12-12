import { Global, css } from "@emotion/react";
import { color, font, radius } from "./tokens";

export function GlobalStyles() {
  return (
    <Global
      styles={css`
        :root {
          --ink: ${color.ink}; --muted: ${color.muted}; --teal: ${color.teal}; --mist: ${color.mist};
          --paper: ${color.paper}; --line: ${color.line}; --date: ${color.date};
          --safe-bottom: env(safe-area-inset-bottom, 0px);
          --nav-h: 64px;
          color-scheme: light;
        }
        *, *::before, *::after { box-sizing: border-box; }
        html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
        body {
          margin: 0; background: ${color.paper}; color: ${color.ink};
          font-family: ${font.ui}; font-size: 1rem; line-height: 1.65;
          -webkit-font-smoothing: antialiased; -webkit-tap-highlight-color: transparent;
          overscroll-behavior-y: none;
        }
        h1, h2, h3, h4 { margin: 0; line-height: 1.3; font-weight: 700; letter-spacing: 0; }
        p { margin: 0; }
        a { color: inherit; text-decoration: none; }
        img, video { max-width: 100%; display: block; }
        button, input, textarea, select { font: inherit; color: inherit; }
        button { cursor: pointer; }
        :focus-visible { outline: 2.5px solid ${color.tealBright}; outline-offset: 2px; border-radius: ${radius.sm}; }
        ::selection { background: ${color.teal}; color: #fff; }
        html { accent-color: ${color.teal}; caret-color: ${color.teal}; scrollbar-color: ${color.mistDeep} transparent; }
        ::-webkit-scrollbar { width: 10px; height: 10px; }
        ::-webkit-scrollbar-thumb { background: ${color.mistDeep}; border-radius: 10px; border: 3px solid ${color.paper}; }
        ::-webkit-scrollbar-track { background: transparent; }
        input::placeholder, textarea::placeholder { color: ${color.muted}; opacity: 1; }
        .num { font-variant-numeric: tabular-nums; }
        .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
        }
      `}
    />
  );
}
