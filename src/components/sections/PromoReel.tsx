"use client";

import { useEffect, useRef, useState } from "react";

/*
 * Промо-ролик студии — первая карточка на странице «Кейсы», во всю ширину.
 * Файлы лежат в public/media и в git не хранятся (в ролике чужой трек): как выложить — docs/deploy.md.
 *
 * Качество: всем устройствам, которые сами сообщают, что плавно покажут 4K в 60 кадров (Media Capabilities API),
 * отдаётся исходник ролика байт в байт, без пересжатия. Запасная копия 1080p — только тем, кто 4K не потянет
 * или включил экономию трафика. Ролик начинает грузиться, когда карточка подходит к экрану; в карточке он
 * играет без звука по кругу, со звуком — в окне просмотра.
 */
const MASTER = { src: "/media/promo-4k.mp4", type: 'video/mp4; codecs="avc1.640034, mp4a.40.2"', width: 3840, height: 2160, bitrate: 8_000_000 };
const FALLBACK = { src: "/media/promo-fallback-1080.mp4", type: 'video/mp4; codecs="avc1.64002a, mp4a.40.2"' };
const POSTER = "/media/promo-poster.png";

async function pickSource(): Promise<string> {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return FALLBACK.src;
  if (!("mediaCapabilities" in navigator)) return MASTER.src;
  try {
    const info = await navigator.mediaCapabilities.decodingInfo({
      type: "file",
      video: { contentType: MASTER.type.replace(", mp4a.40.2", ""), width: MASTER.width, height: MASTER.height, bitrate: MASTER.bitrate, framerate: 60 },
    });
    return info.supported && info.smooth ? MASTER.src : FALLBACK.src;
  } catch {
    return MASTER.src;
  }
}

export default function PromoReel() {
  const card = useRef<HTMLVideoElement>(null);
  const full = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [near, setNear] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    let alive = true;
    pickSource().then((s) => alive && setSrc(s));
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const upd = () => setStill(mq.matches);
    upd();
    mq.addEventListener("change", upd);
    return () => {
      alive = false;
      mq.removeEventListener("change", upd);
    };
  }, []);

  // Грузим, когда карточка подходит к экрану (near); играем, пока она заметно видна (seen)
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const v = card.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setNear(true);
        setSeen(e.isIntersecting && e.intersectionRatio > 0.25);
      },
      { rootMargin: "300px 0px", threshold: [0, 0.25, 0.5] },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);
  // Играть можно только когда у видео уже есть адрес: он появляется после выбора файла и подхода к экрану
  useEffect(() => {
    const v = card.current;
    if (!v || !src || !near) return;
    if (seen && !still && !dialog.current?.open) v.play().catch(() => {});
    else v.pause();
  }, [seen, still, src, near]);

  const open = () => {
    card.current?.pause();
    dialog.current?.showModal();
    const v = full.current;
    if (v) {
      v.currentTime = 0;
      v.play().catch(() => {});
    }
  };
  const onClose = () => {
    full.current?.pause();
    if (!still) card.current?.play().catch(() => {});
  };

  return (
    <div className="case-card reel-card">
      <button type="button" className="case-shot reel-shot" onClick={open} aria-label="Смотреть промо-ролик со звуком">
        <video
          ref={card}
          src={near && src ? src : undefined}
          poster={POSTER}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden
          tabIndex={-1}
          width={3840}
          height={2160}
        />
        <span className="reel-play" aria-hidden>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
          </svg>
          Смотреть со звуком
        </span>
      </button>
      <span className="mt-6 flex items-start justify-between gap-4">
        <span>
          <span className="font-mono block text-[12px] uppercase tracking-[0.12em] text-[var(--label)]">00 · Промо-ролик студии</span>
          <span className="font-display mt-3 block text-[26px] font-medium tracking-[-0.03em] md:text-[32px]">I-agency за 30 секунд</span>
        </span>
        <button type="button" className="case-open" onClick={open}>
          Смотреть <span aria-hidden>→</span>
        </button>
      </span>
      <span className="mt-3 block max-w-[60ch] text-[15px] leading-relaxed text-[var(--muted)]">
        Ролик собран кодом целиком: 3D-сцены, свет, пролёты камеры и монтаж под удары трека — так же мы делаем 3D и анимацию для сайтов клиентов.
      </span>
      <span className="mt-5 flex flex-wrap gap-2">
        {["3D-анимация", "Моушн-дизайн", "Монтаж под музыку", "4K · 60 кадров"].map((t) => (
          <span key={t} className="chip">
            {t}
          </span>
        ))}
      </span>

      <dialog ref={dialog} className="reel-dialog" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()} aria-label="Промо-ролик I-agency">
        <video ref={full} src={src ?? undefined} poster={POSTER} controls playsInline preload="none" width={3840} height={2160} />
        <button type="button" className="reel-close" onClick={() => dialog.current?.close()} aria-label="Закрыть">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </dialog>
    </div>
  );
}
