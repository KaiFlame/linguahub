import { BookOpen } from "lucide-react";

export function Brand() {
  return (
    <span className="brand" aria-label="LinguaHub">
      <span className="brand-mark">
        <BookOpen size={23} aria-hidden="true" />
      </span>
      <span>
        Lingua<span>Hub</span>
      </span>
    </span>
  );
}
