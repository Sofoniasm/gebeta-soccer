"use client";

import { useState } from "react";
import { inputClass } from "@/components/ui";
import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { useT } from "@/components/LangProvider";

/** A password box with an eye button to see what is being typed. Takes the same props as an input. */
export function PasswordInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  const [shown, setShown] = useState(false);
  const t = useT();
  const label = shown ? t("Hide password") : t("Show password");
  return (
    <span className="relative block">
      <input {...props} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${inputClass} pr-12`} />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={label}
        aria-pressed={shown}
        title={label}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-mist transition hover:text-white focus-visible:text-lilac"
      >
        {shown ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
      </button>
    </span>
  );
}
