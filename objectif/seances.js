// ==========================================================
// EN-TÊTE COMPACT : TITRE + DURÉE TOTALE
// ==========================================================

const header = w.addStack();
header.layoutHorizontally();
header.centerAlignContent();

txt(
  header,
  "SÉANCES",
  Font.heavySystemFont(16),
  C.white
);

header.addSpacer();

txt(
  header,
  duration(total),
  Font.boldSystemFont(13),
  C.green
);

w.addSpacer(12);