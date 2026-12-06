export interface FontOption {
  value: string;
  label: string;
}

const DEFAULT_GENERIC = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function getSafeFontStack(fontFamily: string): string {
  if (!fontFamily || !fontFamily.trim()) return DEFAULT_GENERIC;

  // Sanitize: trim semicolons/invalid CSS chars
  const sanitized = fontFamily
    .trim()
    .replace(/;/g, "")
    .replace(/\s+/g, " ");

  const families = sanitized.split(",").map((f) => f.trim()).filter(Boolean);
  if (!families.length) return DEFAULT_GENERIC;

  const hasGeneric = /\b(sans-serif|serif|monospace|cursive|fantasy|system-ui|emoji|math)\b/i.test(families[families.length - 1]);

  if (hasGeneric) {
    return families.join(", ");
  }

  // Add a cross-platform fallback chain after the requested fonts
  return `${sanitized}, ${DEFAULT_GENERIC}`;
}

export const FONT_OPTIONS: FontOption[] = [
  { value: "Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif", label: "Inter" },
  { value: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro', 'Segoe UI', sans-serif", label: "SF Pro" },
  { value: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif", label: "Segoe UI" },
  { value: "Arial, Helvetica, sans-serif", label: "Arial" },
  { value: "'Helvetica Neue', Helvetica, Arial, sans-serif", label: "Helvetica" },
  { value: "Roboto, 'Helvetica Neue', Arial, sans-serif", label: "Roboto" },
  { value: "'Open Sans', sans-serif", label: "Open Sans" },
  { value: "Lato, sans-serif", label: "Lato" },
  { value: "Montserrat, sans-serif", label: "Montserrat" },
  { value: "Poppins, sans-serif", label: "Poppins" },
  { value: "Nunito, sans-serif", label: "Nunito" },
  { value: "Raleway, sans-serif", label: "Raleway" },
  { value: "Merriweather, Georgia, serif", label: "Merriweather" },
  { value: "Georgia, 'Times New Roman', serif", label: "Georgia" },
  { value: "'Times New Roman', Times, serif", label: "Times New Roman" },
  { value: "Verdana, Geneva, sans-serif", label: "Verdana" },
  { value: "Tahoma, Geneva, sans-serif", label: "Tahoma" },
  { value: "'Trebuchet MS', sans-serif", label: "Trebuchet MS" },
  { value: "Calibri, 'Segoe UI', sans-serif", label: "Calibri" },
  { value: "Cambria, Georgia, serif", label: "Cambria" },
  { value: "Garamond, Baskerville, 'Times New Roman', serif", label: "Garamond" },
  { value: "Futura, 'Century Gothic', sans-serif", label: "Futura" },
  { value: "Avenir, 'Helvetica Neue', Helvetica, Arial, sans-serif", label: "Avenir" },
  { value: "'Franklin Gothic Medium', 'Franklin Gothic', Arial, sans-serif", label: "Franklin Gothic" },
  { value: "'Gill Sans', 'Gill Sans MT', Calibri, sans-serif", label: "Gill Sans" },
  { value: "'Century Gothic', Futura, sans-serif", label: "Century Gothic" },
  { value: "Baskerville, 'Times New Roman', serif", label: "Baskerville" },
  { value: "Didot, 'Bodoni MT', serif", label: "Didot" },
  { value: "Optima, Segoe, sans-serif", label: "Optima" },
  { value: "Ubuntu, sans-serif", label: "Ubuntu" },
  { value: "'Noto Sans', sans-serif", label: "Noto Sans" },
  { value: "'Noto Serif', serif", label: "Noto Serif" },
  { value: "'Source Sans 3', 'Source Sans Pro', sans-serif", label: "Source Sans Pro" },
  { value: "'Source Serif 4', 'Source Serif Pro', serif", label: "Source Serif" },
  { value: "'Playfair Display', Georgia, serif", label: "Playfair Display" },
  { value: "'Bebas Neue', sans-serif", label: "Bebas Neue" },
  { value: "Oswald, sans-serif", label: "Oswald" },
  { value: "Quicksand, sans-serif", label: "Quicksand" },
  { value: "'Work Sans', sans-serif", label: "Work Sans" },
  { value: "Cabin, sans-serif", label: "Cabin" },
  { value: "'PT Sans', sans-serif", label: "PT Sans" },
  { value: "'PT Serif', serif", label: "PT Serif" },
  { value: "'Libre Baskerville', Georgia, serif", label: "Libre Baskerville" },
  { value: "'DM Sans', sans-serif", label: "DM Sans" },
  { value: "Lexend, sans-serif", label: "Lexend" },
  { value: "'IBM Plex Sans', sans-serif", label: "IBM Plex Sans" },
  { value: "'IBM Plex Serif', serif", label: "IBM Plex Serif" },
  { value: "Manrope, sans-serif", label: "Manrope" },
  { value: "Rubik, sans-serif", label: "Rubik" },
  { value: "'Plus Jakarta Sans', sans-serif", label: "Plus Jakarta Sans" },
  { value: "'Space Grotesk', sans-serif", label: "Space Grotesk" },
  { value: "'Fira Sans', sans-serif", label: "Fira Sans" },
  { value: "'JetBrains Mono', monospace", label: "JetBrains Mono" },
  { value: "Inconsolata, monospace", label: "Inconsolata" },
  { value: "'Crimson Text', Georgia, serif", label: "Crimson Text" },
  { value: "'Abril Fatface', Georgia, serif", label: "Abril Fatface" },
  { value: "'Exo 2', sans-serif", label: "Exo 2" },
  { value: "Comfortaa, sans-serif", label: "Comfortaa" },
];
