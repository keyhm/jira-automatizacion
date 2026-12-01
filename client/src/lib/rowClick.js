// Controles de una fila (y sus menús o ventanas emergentes, que son "fixed"):
// un clic en ellos hace su propia acción y no debe abrir el detalle.
const OWN_ACTION = 'a, button, input, select, textarea, label, .fixed, [data-no-row-click]';

export function isRowClick(event) {
  if (event.target.closest(OWN_ACTION)) return false;
  // Si se está seleccionando texto para copiarlo, tampoco se abre.
  return !window.getSelection()?.toString();
}
