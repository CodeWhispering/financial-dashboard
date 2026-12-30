import { onBeforeUnmount, onMounted, ref } from 'vue';

/** Largura de um elemento, acompanhando redimensionamentos. */
export function useWidth(el, fallback = 640) {
  const width = ref(fallback);
  let observer;
  onMounted(() => {
    const measure = () => {
      const w = el.value?.getBoundingClientRect().width;
      if (w) width.value = w;
    };
    measure();
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(measure);
      observer.observe(el.value);
    }
  });
  onBeforeUnmount(() => observer?.disconnect());
  return width;
}
