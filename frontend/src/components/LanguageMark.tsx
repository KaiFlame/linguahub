import { languageIdentity } from "../types/languages";

export function LanguageMark({ code }: { code: string }) {
  const { colors } = languageIdentity(code);
  return (
    <span className="language-mark" aria-hidden="true">
      {colors.map((color, index) => (
        <i key={index} style={{ backgroundColor: color }} />
      ))}
    </span>
  );
}
