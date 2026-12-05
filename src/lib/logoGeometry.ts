/**
 * Знак I-agency: три одинаковых параллельных слеша «///».
 * Единственный источник формы: из этих чисел строятся 3D-модель, SVG в шапке и футере,
 * иконка вкладки, превью для соцсетей и файлы в public/brand.
 *
 * Пропорции взяты с первых двух палок прежней модели logo-silver.glb (их одобрил руководитель)
 * и отзеркалены: было «\\», стало «//».
 * Оси: X вправо, Y вверх, единицы — единицы 3D-сцены.
 */

/** Высота слеша: от нижнего торца до верхнего. */
export const LOGO_H = 2.93;
/** Ширина горизонтального торца (одинаковая сверху и снизу у всех слешей). */
export const LOGO_END = 0.38;
/** Сдвиг верхнего торца вправо относительно нижнего — задаёт наклон. */
export const LOGO_RUN = 0.88;
/** Шаг между слешами по горизонтали (левый край → левый край соседнего). */
export const LOGO_PITCH = 0.77;
/** Глубина 3D-знака. */
export const LOGO_DEPTH = 0.45;
/** Фаска по краям лицевой и задней граней. Силуэт знака она не меняет: срезает внутрь. */
export const LOGO_BEVEL = 0.028;

export const LOGO_COUNT = 3;

export type Pt = [number, number];

/** Полная ширина знака. */
export const LOGO_W = (LOGO_COUNT - 1) * LOGO_PITCH + LOGO_END + LOGO_RUN;

/** Рамка знака; знак отцентрован в нуле. */
export const LOGO_BOX = {
  minX: -LOGO_W / 2,
  maxX: LOGO_W / 2,
  minY: -LOGO_H / 2,
  maxY: LOGO_H / 2,
};

/**
 * Контуры слешей слева направо. Каждый — по часовой стрелке (Y вверх),
 * начиная с левого верхнего угла: [верх-лево, верх-право, низ-право, низ-лево].
 */
export const LOGO_OUTLINES: Pt[][] = Array.from({ length: LOGO_COUNT }, (_, i) => {
  const x = LOGO_BOX.minX + i * LOGO_PITCH; // левый край нижнего торца
  const top = LOGO_BOX.maxY;
  const bottom = LOGO_BOX.minY;
  return [
    [x + LOGO_RUN, top],
    [x + LOGO_RUN + LOGO_END, top],
    [x + LOGO_END, bottom],
    [x, bottom],
  ];
});

/** Наклон слеша от вертикали, в градусах. */
export const LOGO_ANGLE = (Math.atan(LOGO_RUN / LOGO_H) * 180) / Math.PI;
