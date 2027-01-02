/** The table layout being tried out: opened with ?grafica=tavolo, unknown to everybody else. */
export const startsOnTabletop = (): boolean =>
  new URLSearchParams(window.location.search).get('grafica') === 'tavolo';
