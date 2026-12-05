export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.SWEEPER_ENABLED !== "on") return;

  const { mulaiPenyapu } = await import("./lib/proses/penyapu");
  const { penanganWhatsApp } = await import("./lib/proses/penangan-whatsapp");
  mulaiPenyapu(penanganWhatsApp);
}
