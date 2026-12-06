/**
 * Есть ли в браузере WebGL. Без него three.js бросает ошибку при создании холста, и раньше из-за этого
 * падала вся страница («This page couldn’t load»). Теперь 3D просто не показываем: на главной вместо
 * объёмного знака стоит плоский, на «Контактах» нет сферы — текст, квиз и ссылки работают как обычно.
 */
let cached: boolean | null = null;

export function hasWebGL(): boolean {
  if (cached !== null) return cached;
  try {
    const canvas = document.createElement("canvas");
    cached = !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    cached = false;
  }
  return cached;
}
