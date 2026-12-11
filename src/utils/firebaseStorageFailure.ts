export const STORAGE_BILLING_DISABLED = "storage/billing-disabled";

// The SDK can expose a billing rejection as storage/unauthorized. Inspect the
// provider response as well, without treating every permission error as billing.
export function isStorageBillingDisabled(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as { code?: string; message?: string; serverResponse?: string; customData?: { serverResponse?: string } };
  if (value.code === STORAGE_BILLING_DISABLED) return true;
  return [value.message, value.serverResponse, value.customData?.serverResponse].some(text =>
    typeof text === "string" && /billing account.{0,120}(disabled|delinquent)|billing.{0,60}disabled in state/i.test(text));
}

export function storageBillingError(): Error & { code: string } {
  return Object.assign(new Error("El almacenamiento de imágenes está suspendido por un problema de facturación de Google Cloud. El administrador debe reactivar la cuenta de facturación del proyecto perfilador-remoto. Las imágenes pendientes permanecen en este dispositivo; después podrás reintentar su guardado."), { code: STORAGE_BILLING_DISABLED });
}

export function shouldRetryCabinetIntegration(error: unknown): boolean {
  return !isStorageBillingDisabled(error) && (error as { code?: string } | null)?.code !== "storage/unauthorized";
}
