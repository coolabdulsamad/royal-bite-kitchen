import { useEffect, useState } from "react";
import {
  getCustomerSession,
  saveCustomerSession,
  type CustomerSession,
} from "@/lib/apiAuth";

/** React hook: live customer session for the shop pages (menu, checkout, account). */
export function useCustomer(): [CustomerSession | null, (s: CustomerSession | null) => void] {
  const [session, setSession] = useState<CustomerSession | null>(() => getCustomerSession());
  useEffect(() => {
    const refresh = () => setSession(getCustomerSession());
    window.addEventListener("rbk-customer", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("rbk-customer", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return [session, saveCustomerSession];
}

export function signOutCustomer() {
  saveCustomerSession(null);
}
