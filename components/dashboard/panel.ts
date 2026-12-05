// Keadaan panel samping. Dipakai layout server (cookie) dan rangka klien (lebar layar).

/** Nama cookie mengikuti components/ui/sidebar.tsx, yang menulisnya saat panel dibuka atau diciutkan. */
export const COOKIE_PANEL = "sidebar_state";

/** Tablet dan laptop kecil mulai ciut. */
export const LAYAR_PANEL_CIUT = "(min-width: 768px) and (max-width: 1279px)";

export function bacaPilihanPanel(nilai: string | undefined) {
  return nilai === "true" ? true : nilai === "false" ? false : undefined;
}

export function panelTerbuka(pilihan: boolean | undefined, layarSempit: boolean) {
  return pilihan ?? !layarSempit;
}
