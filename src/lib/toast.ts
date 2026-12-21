import { createContext, useContext, type ReactNode } from "react";

export interface ToastOptions {
  title: string;
  description?: string;
  icon?: ReactNode;
}

export const ToastContext = createContext<((toast: ToastOptions) => void) | null>(null);

export const useToast = () => {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside <ToastProvider>.");
  return value;
};
