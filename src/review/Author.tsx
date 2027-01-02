import { t } from "./i18n";

const REPORT = "Report a problem";

const LINKS = [
  { label: "Telegram", href: "https://t.me/mirzohidsalimov" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/mirzohid-salimov/" },
  { label: "GitHub", href: "https://github.com/Mirzohid22" },
  { label: REPORT, href: "https://github.com/Mirzohid22/chess-review/issues/new" },
];

/** Who made this, and how to reach them. */
export default function Author() {
  return (
    <section id="contact" aria-labelledby="contact-title" className="order-1 mt-8 scroll-mt-6 border-t border-line pt-5">
      <h2 id="contact-title" className="font-extrabold">
        {t("Made by")}{" "}
        <a href="https://www.mirzohid.online" target="_blank" rel="noreferrer" className="text-accent-soft underline-offset-4 hover:underline">
          Mirzohid Salimov
        </a>
      </h2>
      <p className="mt-1 text-sm text-muted">{t("Found a bug, have an idea, or just want to say hi? I'd love to hear from you.")}</p>
      <ul className="mt-3 grid grid-cols-2 gap-2">
        {LINKS.map(({ label, href }) => (
          <li key={label}>
            <a href={href} target="_blank" rel="noreferrer" className="btn-quiet block text-center">
              {label === REPORT ? t(REPORT) : label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
