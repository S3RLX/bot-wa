/** Gaya Koa: middleware (ctx, next). Tidak memanggil next() = pipeline berhenti. */
export const compose = (middlewares) => (ctx) => {
  let index = -1;
  const dispatch = async (i) => {
    if (i <= index) throw new Error('next() dipanggil lebih dari sekali');
    index = i;
    const fn = middlewares[i];
    return fn ? fn(ctx, () => dispatch(i + 1)) : undefined;
  };
  return dispatch(0);
};
