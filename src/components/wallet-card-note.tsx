import "server-only";
import { quantLang } from "@/lib/quant-format";
import { walletNoteLinks } from "@/lib/wallet-note-links";

export function CardNote({ value }: { value: string }) {
  return (
    <span lang={quantLang(value)} dir="auto" className="cards-text">
      {walletNoteLinks(value).map((part, index) => part.href ? (
        <a key={index} href={part.href} className="cards-note-link"
          target="_blank" rel="noopener noreferrer">{part.text}</a>
      ) : part.text)}
    </span>
  );
}
