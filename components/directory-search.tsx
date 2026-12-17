"use client";

import { useRef } from "react";
import { Search, X } from "lucide-react";

export function DirectorySearch({ label, placeholder, value, onChange }: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  function clear() {
    onChange("");
    input.current?.focus();
  }
  return <div className="search">
    <Search size={18} aria-hidden="true" />
    <input ref={input} type="text" aria-label={label} placeholder={placeholder} value={value}
      onChange={event => onChange(event.target.value)} onKeyDown={event => {
        if (event.key === "Escape" && value) { event.preventDefault(); clear(); }
      }} />
    {value && <button type="button" className="search-clear" onClick={clear} aria-label="Clear search" title="Clear search">
      <X size={18} aria-hidden="true" />
    </button>}
  </div>;
}
