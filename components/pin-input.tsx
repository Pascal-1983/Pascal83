"use client";

import { useState, type Ref } from "react";

export function PinInput({ name, autoComplete, disabled, value, onChange, inputRef }: {
  name: string;
  autoComplete: string;
  disabled?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const [localValue, setLocalValue] = useState("");
  const digits = value ?? localValue;
  return <span className="pin-input">
    <input ref={inputRef} className="pin-entry" name={name} type="password" inputMode="numeric"
      autoComplete={autoComplete} pattern="[0-9]{4}" required disabled={disabled} value={digits}
      onChange={event => {
        const next = event.target.value.replace(/\D/g, "").slice(0, 4);
        if (onChange) onChange(next);
        else setLocalValue(next);
      }} />
    <span className="pin-boxes" aria-hidden="true">
      {[0, 1, 2, 3].map(index => <span key={index} data-current={index === Math.min(digits.length, 3)}>
        {digits[index] ? "●" : ""}
      </span>)}
    </span>
  </span>;
}
