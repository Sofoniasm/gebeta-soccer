"use client";

import { useFormStatus } from "react-dom";
import { SpinnerIcon } from "@/components/icons";

/** A submit button that shows a spinner and cannot be tapped twice while its form is being sent
 *  (log out can take a moment: without this the button looks stuck). */
export default function PendingButton({ className = "", children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button {...rest} type="submit" disabled={pending} aria-busy={pending} className={`${className} ${pending ? "cursor-wait opacity-70" : ""}`}>
      {pending ? <SpinnerIcon size={16} /> : children}
    </button>
  );
}
