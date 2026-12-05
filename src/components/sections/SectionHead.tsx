type Props = { index: string; label: string; title: React.ReactNode; aside?: React.ReactNode };

/** Шапка раздела: моно-подпись с номером, крупный заголовок и короткий текст сбоку. */
export default function SectionHead({ index, label, title, aside }: Props) {
  return (
    <div className="mb-14 grid gap-8 md:mb-20 md:grid-cols-12 md:items-end">
      <div className="md:col-span-8">
        <p className="reveal font-mono mb-6 text-[11px] uppercase tracking-[0.22em] text-[var(--muted)]">
          <span className="text-white">{index}</span> / {label}
        </p>
        <h1 className="reveal font-display text-[clamp(30px,4.6vw,76px)] font-medium leading-[1.02] tracking-[-0.035em]">
          {title}
        </h1>
      </div>
      {aside && (
        <p className="reveal max-w-[38ch] text-[15px] leading-relaxed text-[var(--muted)] md:col-span-4 md:justify-self-end md:text-base">
          {aside}
        </p>
      )}
    </div>
  );
}
