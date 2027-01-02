/** Everybody plays on the tabletop; ?grafica=classica opens the match with the previous look. */
export const startsOnTabletop = (): boolean =>
  new URLSearchParams(window.location.search).get('grafica') !== 'classica';
